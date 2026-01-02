import express from "express";
import {
    createProduct,
    getProducts,
    getProductById,
    updateProduct,
    deleteProduct,
    addReview,
    getFeaturedProducts,
    getRelatedProducts,
} from "../controllers/product.controller.js";
import { protectRoute, isSeller } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/", getProducts);
router.get("/featured", getFeaturedProducts);
router.get("/:id", getProductById);
router.get("/:id/related", getRelatedProducts);

// Protected routes
router.post("/", protectRoute, isSeller, createProduct);
router.put("/:id", protectRoute, isSeller, updateProduct);
router.delete("/:id", protectRoute, isSeller, deleteProduct);
router.post("/:id/reviews", protectRoute, addReview);

export default router;