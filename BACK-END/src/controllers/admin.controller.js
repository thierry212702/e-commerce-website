import User from "../models/user.model.js";
import Product from "../models/product.model.js";
import Order from "../models/order.model.js";
import Coupon from "../models/coupon.model.js";

export const getDashboardStats = async (req, res) => {
    try {
        const [
            totalUsers,
            totalProducts,
            totalOrders,
            totalRevenue,
            recentOrders,
            lowStockProducts,
            topSellingProducts,
        ] = await Promise.all([
            User.countDocuments(),
            Product.countDocuments(),
            Order.countDocuments(),
            Order.aggregate([
                { $match: { "payment.status": "completed" } },
                { $group: { _id: null, total: { $sum: "$totalPrice" } } },
            ]),
            Order.find()
                .sort({ createdAt: -1 })
                .limit(10)
                .populate("user", "fullName email"),
            Product.find({ stock: { $lt: 10 } }).limit(10),
            Product.aggregate([
                { $sort: { numReviews: -1 } },
                { $limit: 10 },
                { $project: { name: 1, rating: 1, numReviews: 1, stock: 1 } },
            ]),
        ]);

        // Calculate monthly revenue
        const currentDate = new Date();
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(currentDate.getMonth() - 6);

        const monthlyRevenue = await Order.aggregate([
            {
                $match: {
                    "payment.status": "completed",
                    createdAt: { $gte: sixMonthsAgo },
                },
            },
            {
                $group: {
                    _id: {
                        year: { $year: "$createdAt" },
                        month: { $month: "$createdAt" },
                    },
                    revenue: { $sum: "$totalPrice" },
                    orders: { $sum: 1 },
                },
            },
            { $sort: { "_id.year": 1, "_id.month": 1 } },
        ]);

        res.status(200).json({
            stats: {
                totalUsers,
                totalProducts,
                totalOrders,
                totalRevenue: totalRevenue[0]?.total || 0,
            },
            recentOrders,
            lowStockProducts,
            topSellingProducts,
            monthlyRevenue,
        });
    } catch (error) {
        console.log("Error in getDashboardStats:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getUsers = async (req, res) => {
    try {
        const { page = 1, limit = 20, role, search } = req.query;

        const query = {};
        if (role) query.role = role;
        if (search) {
            query.$or = [
                { fullName: { $regex: search, $options: "i" } },
                { email: { $regex: search, $options: "i" } },
            ];
        }

        const users = await User.find(query)
            .select("-password")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(Number(limit));

        const total = await User.countDocuments(query);

        res.status(200).json({
            users,
            totalPages: Math.ceil(total / limit),
            currentPage: Number(page),
            totalUsers: total,
        });
    } catch (error) {
        console.log("Error in getUsers:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, isVerified } = req.body;

        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const updates = {};
        if (role) updates.role = role;
        if (isVerified !== undefined) updates.isVerified = isVerified;

        const updatedUser = await User.findByIdAndUpdate(
            id,
            updates,
            { new: true, select: "-password" }
        );

        res.status(200).json({
            message: "User updated successfully",
            user: updatedUser,
        });
    } catch (error) {
        console.log("Error in updateUser:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        // Prevent deleting admin accounts
        if (user.role === "admin") {
            return res.status(403).json({ message: "Cannot delete admin accounts" });
        }

        // Delete user's products if they're a seller
        if (user.role === "seller") {
            await Product.deleteMany({ seller: id });
        }

        await User.findByIdAndDelete(id);

        res.status(200).json({ message: "User deleted successfully" });
    } catch (error) {
        console.log("Error in deleteUser:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getAdminProducts = async (req, res) => {
    try {
        const { page = 1, limit = 20, category, status, search } = req.query;

        const query = {};
        if (category) query.category = category;
        if (status === "active") query.isActive = true;
        if (status === "inactive") query.isActive = false;
        if (search) {
            query.$text = { $search: search };
        }

        const products = await Product.find(query)
            .populate("seller", "fullName email")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(Number(limit));

        const total = await Product.countDocuments(query);

        res.status(200).json({
            products,
            totalPages: Math.ceil(total / limit),
            currentPage: Number(page),
            totalProducts: total,
        });
    } catch (error) {
        console.log("Error in getAdminProducts:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const toggleProductStatus = async (req, res) => {
    try {
        const { id } = req.params;

        const product = await Product.findById(id);
        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        product.isActive = !product.isActive;
        await product.save();

        res.status(200).json({
            message: `Product ${product.isActive ? "activated" : "deactivated"}`,
            product,
        });
    } catch (error) {
        console.log("Error in toggleProductStatus:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getSalesReport = async (req, res) => {
    try {
        const { startDate, endDate, groupBy = "day" } = req.query;

        const matchStage = {};
        if (startDate || endDate) {
            matchStage.createdAt = {};
            if (startDate) matchStage.createdAt.$gte = new Date(startDate);
            if (endDate) matchStage.createdAt.$lte = new Date(endDate);
        }
        matchStage["payment.status"] = "completed";

        let groupStage;
        switch (groupBy) {
            case "day":
                groupStage = {
                    $group: {
                        _id: {
                            year: { $year: "$createdAt" },
                            month: { $month: "$createdAt" },
                            day: { $dayOfMonth: "$createdAt" },
                        },
                        revenue: { $sum: "$totalPrice" },
                        orders: { $sum: 1 },
                        items: { $sum: { $size: "$orderItems" } },
                    },
                };
                break;
            case "month":
                groupStage = {
                    $group: {
                        _id: {
                            year: { $year: "$createdAt" },
                            month: { $month: "$createdAt" },
                        },
                        revenue: { $sum: "$totalPrice" },
                        orders: { $sum: 1 },
                        items: { $sum: { $size: "$orderItems" } },
                    },
                };
                break;
            case "category":
                // This requires additional processing
                groupStage = {
                    $group: {
                        _id: null,
                        revenue: { $sum: "$totalPrice" },
                        orders: { $sum: 1 },
                    },
                };
                break;
        }

        const report = await Order.aggregate([
            { $match: matchStage },
            groupStage,
            { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
        ]);

        // Get top products
        const topProducts = await Order.aggregate([
            { $match: matchStage },
            { $unwind: "$orderItems" },
            {
                $group: {
                    _id: "$orderItems.product",
                    totalQuantity: { $sum: "$orderItems.quantity" },
                    totalRevenue: { $sum: { $multiply: ["$orderItems.price", "$orderItems.quantity"] } },
                },
            },
            { $sort: { totalRevenue: -1 } },
            { $limit: 10 },
            {
                $lookup: {
                    from: "products",
                    localField: "_id",
                    foreignField: "_id",
                    as: "productDetails",
                },
            },
            { $unwind: "$productDetails" },
        ]);

        res.status(200).json({
            report,
            topProducts,
        });
    } catch (error) {
        console.log("Error in getSalesReport:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getAdminOrders = async (req, res) => {
    try {
        const { status, page = 1, limit = 20 } = req.query;

        const query = {};
        if (status) query.orderStatus = status;

        const orders = await Order.find(query)
            .populate("user", "fullName email")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(Number(limit));

        const total = await Order.countDocuments(query);

        res.status(200).json({
            orders,
            totalPages: Math.ceil(total / limit),
            currentPage: Number(page),
            totalOrders: total,
        });
    } catch (error) {
        console.log("Error in getAdminOrders:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getSellerOrders = async (req, res) => {
    try {
        const { status, page = 1, limit = 20 } = req.query;
        const sellerId = req.user._id;

        // Get all products by this seller
        const sellerProducts = await Product.find({ seller: sellerId }).select("_id");
        const productIds = sellerProducts.map(product => product._id);

        const query = {
            "orderItems.product": { $in: productIds }
        };

        if (status) query.orderStatus = status;

        const orders = await Order.find(query)
            .populate("user", "fullName email")
            .populate("orderItems.product", "name seller")
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(Number(limit));

        const total = await Order.countDocuments(query);

        res.status(200).json({
            orders,
            totalPages: Math.ceil(total / limit),
            currentPage: Number(page),
            totalOrders: total,
        });
    } catch (error) {
        console.log("Error in getSellerOrders:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};