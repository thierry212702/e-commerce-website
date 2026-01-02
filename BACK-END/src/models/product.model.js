import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
    },
    comment: {
        type: String,
        required: true,
    },
    images: [String],
}, { timestamps: true });

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        description: {
            type: String,
            required: true,
        },
        price: {
            type: Number,
            required: true,
            min: 0,
        },
        discountPrice: {
            type: Number,
            min: 0,
        },
        category: {
            type: String,
            required: true,
            enum: ["electronics", "fashion", "home", "sports", "books", "beauty", "toys", "other"],
        },
        subCategory: {
            type: String,
        },
        brand: {
            type: String,
        },
        stock: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
        },
        images: [{
            url: String,
            public_id: String,
        }],
        featuredImage: {
            type: String,
        },
        seller: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        specifications: {
            type: Map,
            of: String,
        },
        rating: {
            type: Number,
            default: 0,
            min: 0,
            max: 5,
        },
        numReviews: {
            type: Number,
            default: 0,
        },
        reviews: [reviewSchema],
        tags: [String],
        isFeatured: {
            type: Boolean,
            default: false,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        weight: Number,
        dimensions: {
            length: Number,
            width: Number,
            height: Number,
        },
    },
    { timestamps: true }
);

productSchema.index({ name: "text", description: "text", category: "text", brand: "text" });

const Product = mongoose.model("Product", productSchema);

export default Product;