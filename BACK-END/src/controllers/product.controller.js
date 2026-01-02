import Product from "../models/product.model.js";
import cloudinary from "../lib/cloudinary.js";

export const createProduct = async (req, res) => {
    try {
        const {
            name,
            description,
            price,
            discountPrice,
            category,
            subCategory,
            brand,
            stock,
            specifications,
            tags,
            weight,
            dimensions,
        } = req.body;

        if (!name || !description || !price || !category || !stock) {
            return res.status(400).json({ message: "Required fields are missing" });
        }

        let images = [];
        if (req.body.images && Array.isArray(req.body.images)) {
            for (const image of req.body.images) {
                if (image) {
                    const uploadResponse = await cloudinary.uploader.upload(image, {
                        folder: "products",
                    });
                    images.push({
                        url: uploadResponse.secure_url,
                        public_id: uploadResponse.public_id,
                    });
                }
            }
        }

        const product = new Product({
            name,
            description,
            price,
            discountPrice: discountPrice || undefined,
            category,
            subCategory: subCategory || undefined,
            brand: brand || undefined,
            stock,
            images,
            featuredImage: images[0]?.url,
            seller: req.user._id,
            specifications: specifications ? JSON.parse(specifications) : {},
            tags: tags ? tags.split(",").map(tag => tag.trim()) : [],
            weight: weight || undefined,
            dimensions: dimensions ? JSON.parse(dimensions) : undefined,
        });

        await product.save();

        res.status(201).json({
            message: "Product created successfully",
            product,
        });
    } catch (error) {
        console.log("Error in createProduct:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getProducts = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            category,
            minPrice,
            maxPrice,
            sortBy = "createdAt",
            order = "desc",
            search,
            rating,
        } = req.query;

        const query = { isActive: true };

        if (category) query.category = category;
        if (minPrice || maxPrice) {
            query.price = {};
            if (minPrice) query.price.$gte = Number(minPrice);
            if (maxPrice) query.price.$lte = Number(maxPrice);
        }
        if (rating) query.rating = { $gte: Number(rating) };
        if (search) {
            query.$text = { $search: search };
        }

        const sortOptions = {};
        sortOptions[sortBy] = order === "asc" ? 1 : -1;

        const products = await Product.find(query)
            .populate("seller", "fullName email")
            .sort(sortOptions)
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
        console.log("Error in getProducts:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getProductById = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id)
            .populate("seller", "fullName email profilePic")
            .populate("reviews.user", "fullName profilePic");

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        res.status(200).json(product);
    } catch (error) {
        console.log("Error in getProductById:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        // Check if user is seller or admin
        if (product.seller.toString() !== req.user._id.toString() && req.user.role !== "admin") {
            return res.status(403).json({ message: "Not authorized to update this product" });
        }

        const updates = req.body;

        // Handle image updates
        if (updates.images && Array.isArray(updates.images)) {
            const newImages = [];
            for (const image of updates.images) {
                if (image.startsWith("data:image")) {
                    const uploadResponse = await cloudinary.uploader.upload(image, {
                        folder: "products",
                    });
                    newImages.push({
                        url: uploadResponse.secure_url,
                        public_id: uploadResponse.public_id,
                    });
                } else {
                    newImages.push({ url: image });
                }
            }
            updates.images = newImages;
            updates.featuredImage = newImages[0]?.url;
        }

        const updatedProduct = await Product.findByIdAndUpdate(
            req.params.id,
            updates,
            { new: true, runValidators: true }
        );

        res.status(200).json({
            message: "Product updated successfully",
            product: updatedProduct,
        });
    } catch (error) {
        console.log("Error in updateProduct:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const deleteProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        if (product.seller.toString() !== req.user._id.toString() && req.user.role !== "admin") {
            return res.status(403).json({ message: "Not authorized to delete this product" });
        }

        // Delete images from Cloudinary
        for (const image of product.images) {
            if (image.public_id) {
                await cloudinary.uploader.destroy(image.public_id);
            }
        }

        await Product.findByIdAndDelete(req.params.id);

        res.status(200).json({ message: "Product deleted successfully" });
    } catch (error) {
        console.log("Error in deleteProduct:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const addReview = async (req, res) => {
    try {
        const { rating, comment, images } = req.body;
        const productId = req.params.id;

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        // Check if user already reviewed
        const alreadyReviewed = product.reviews.find(
            review => review.user.toString() === req.user._id.toString()
        );

        if (alreadyReviewed) {
            return res.status(400).json({ message: "Product already reviewed" });
        }

        const review = {
            user: req.user._id,
            rating: Number(rating),
            comment,
            images: images || [],
        };

        product.reviews.push(review);
        product.numReviews = product.reviews.length;

        // Calculate average rating
        product.rating = product.reviews.reduce((acc, item) => item.rating + acc, 0) / product.reviews.length;

        await product.save();

        res.status(201).json({ message: "Review added successfully" });
    } catch (error) {
        console.log("Error in addReview:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getFeaturedProducts = async (req, res) => {
    try {
        const featuredProducts = await Product.find({ isFeatured: true, isActive: true })
            .limit(10)
            .populate("seller", "fullName");

        res.status(200).json(featuredProducts);
    } catch (error) {
        console.log("Error in getFeaturedProducts:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const getRelatedProducts = async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        const relatedProducts = await Product.find({
            _id: { $ne: product._id },
            category: product.category,
            isActive: true,
        })
            .limit(5)
            .populate("seller", "fullName");

        res.status(200).json(relatedProducts);
    } catch (error) {
        console.log("Error in getRelatedProducts:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};

export const updateProductStock = async (req, res) => {
    try {
        const { productId, quantity } = req.body;

        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({ message: "Product not found" });
        }

        if (product.stock < quantity) {
            return res.status(400).json({ message: "Insufficient stock" });
        }

        product.stock -= quantity;
        await product.save();

        res.status(200).json({ message: "Stock updated successfully" });
    } catch (error) {
        console.log("Error in updateProductStock:", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
};