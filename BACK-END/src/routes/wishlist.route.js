import express from "express";
import {
    addToWishlist,
    getWishlist,
    removeFromWishlist,
    moveToCart,
} from "../controllers/wishlist.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protectRoute);

router.get("/", getWishlist);
router.post("/add", addToWishlist);
router.delete("/remove/:productId", removeFromWishlist);
router.post("/move-to-cart", moveToCart);

export default router;