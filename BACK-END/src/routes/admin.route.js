import express from "express";
import {
    getDashboardStats,
    getUsers,
    updateUser,
    deleteUser,
    getAdminProducts,
    toggleProductStatus,
    getSalesReport,
    getAdminOrders,
    getSellerOrders,
} from "../controllers/admin.controller.js";
import { protectRoute, isAdmin, isSeller } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protectRoute);

// Admin dashboard
router.get("/dashboard", isAdmin, getDashboardStats);
router.get("/sales-report", isAdmin, getSalesReport);

// User management
router.get("/users", isAdmin, getUsers);
router.put("/users/:id", isAdmin, updateUser);
router.delete("/users/:id", isAdmin, deleteUser);

// Product management
router.get("/products", isAdmin, getAdminProducts);
router.put("/products/:id/toggle", isAdmin, toggleProductStatus);

// Order management
router.get("/orders", isAdmin, getAdminOrders);
router.get("/orders/seller", isSeller, getSellerOrders);

export default router;