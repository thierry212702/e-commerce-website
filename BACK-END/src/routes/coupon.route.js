import express from "express";
import {
    createCoupon,
    getCoupons,
    getCouponByCode,
    validateCoupon,
    updateCoupon,
    deleteCoupon,
} from "../controllers/coupon.controller.js";
import { protectRoute, isAdmin } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get("/code/:code", getCouponByCode);
router.post("/validate", validateCoupon);

// Admin routes
router.use(protectRoute, isAdmin);

router.post("/", createCoupon);
router.get("/", getCoupons);
router.put("/:id", updateCoupon);
router.delete("/:id", deleteCoupon);

export default router;