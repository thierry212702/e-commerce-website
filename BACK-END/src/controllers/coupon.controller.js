import Coupon from "../models/coupon.model.js";

export const createCoupon = async (req, res) => {
    try {
        const {
            code,
            description,
            discountType,
            discountValue,
            minPurchase,
            maxDiscount,
            startDate,
            endDate,
            usageLimit,
            applicableCategories,
            applicableProducts,
        } = req.body;

        // Check if coupon already exists
        const existingCoupon = await Coupon.findOne({ code: code.toUpperCase() });
        if (existingCoupon) {
            return res.status(400).json({ message: "Coupon code already exists" });
        }

        const coupon = new Coupon({
            code: code.toUpperCase(),
            description,
            discountType,
            discountValue: Number(discountValue),
            minPurchase: minPurchase ? Number(minPurchase) : 0,
            maxDiscount: maxDiscount ? Number(maxDiscount) : undefined,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            usageLimit: usageLimit ? Number(usageLimit) : null,
            applicableCategories: applicableCategories ? applicableCategories.split(",") : [],
            applicableProducts: applicableProducts ? applicableProducts.split(",") : [],
        });

        await coupon.save();

        res.status(201).json({
            message: "Coupon created successfully",
            coupon,
        });
    } catch (error) {
        console.log("Error in createCoupon:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getCoupons = async (req, res) => {
    try {
        const coupons = await Coupon.find().sort({ createdAt: -1 });
        res.status(200).json(coupons);
    } catch (error) {
        console.log("Error in getCoupons:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getCouponByCode = async (req, res) => {
    try {
        const { code } = req.params;

        const coupon = await Coupon.findOne({
            code: code.toUpperCase(),
            isActive: true,
            startDate: { $lte: new Date() },
            endDate: { $gte: new Date() },
        });

        if (!coupon) {
            return res.status(404).json({ message: "Coupon not found or expired" });
        }

        if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
            return res.status(400).json({ message: "Coupon usage limit reached" });
        }

        res.status(200).json(coupon);
    } catch (error) {
        console.log("Error in getCouponByCode:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const validateCoupon = async (req, res) => {
    try {
        const { code, cartTotal, products } = req.body;

        const coupon = await Coupon.findOne({
            code: code.toUpperCase(),
            isActive: true,
            startDate: { $lte: new Date() },
            endDate: { $gte: new Date() },
        });

        if (!coupon) {
            return res.status(400).json({
                valid: false,
                message: "Invalid or expired coupon"
            });
        }

        if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
            return res.status(400).json({
                valid: false,
                message: "Coupon usage limit reached",
            });
        }

        if (cartTotal < coupon.minPurchase) {
            return res.status(400).json({
                valid: false,
                message: `Minimum purchase of $${coupon.minPurchase} required`,
            });
        }

        // Check if products are applicable
        if (coupon.applicableCategories.length > 0 || coupon.applicableProducts.length > 0) {
            const applicable = products.some(product => {
                const categoryMatch = coupon.applicableCategories.includes(product.category);
                const productMatch = coupon.applicableProducts.includes(product._id);
                return categoryMatch || productMatch;
            });

            if (!applicable) {
                return res.status(400).json({
                    valid: false,
                    message: "Coupon not applicable to selected items",
                });
            }
        }

        // Calculate discount
        let discount = 0;
        if (coupon.discountType === "percentage") {
            discount = (cartTotal * coupon.discountValue) / 100;
            if (coupon.maxDiscount && discount > coupon.maxDiscount) {
                discount = coupon.maxDiscount;
            }
        } else {
            discount = coupon.discountValue;
        }

        res.status(200).json({
            valid: true,
            discount: discount.toFixed(2),
            coupon: {
                code: coupon.code,
                discountType: coupon.discountType,
                discountValue: coupon.discountValue,
            },
        });
    } catch (error) {
        console.log("Error in validateCoupon:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateCoupon = async (req, res) => {
    try {
        const coupon = await Coupon.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        );

        if (!coupon) {
            return res.status(404).json({ message: "Coupon not found" });
        }

        res.status(200).json({
            message: "Coupon updated successfully",
            coupon,
        });
    } catch (error) {
        console.log("Error in updateCoupon:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const deleteCoupon = async (req, res) => {
    try {
        const coupon = await Coupon.findByIdAndDelete(req.params.id);

        if (!coupon) {
            return res.status(404).json({ message: "Coupon not found" });
        }

        res.status(200).json({ message: "Coupon deleted successfully" });
    } catch (error) {
        console.log("Error in deleteCoupon:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};