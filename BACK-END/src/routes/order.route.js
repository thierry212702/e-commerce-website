import express from "express";
import {
    createOrder,
    createPaymentIntent,
    getOrders,
    getOrderById,
    updateOrderStatus,
    stripeWebhook,
} from "../controllers/order.controller.js";
import { protectRoute, isAdmin, isSeller } from "../middleware/auth.middleware.js";

const router = express.Router();

// Stripe webhook (needs to be before body parsing middleware)
router.post("/webhook", express.raw({ type: "application/json" }), stripeWebhook);

// Protected routes
router.use(protectRoute);

router.post("/", createOrder);
router.post("/create-payment-intent", createPaymentIntent);
router.get("/", getOrders);
router.get("/:id", getOrderById);

// Admin/Seller routes
router.put("/:id/status", updateOrderStatus);

export default router;