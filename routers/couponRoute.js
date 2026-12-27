import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import { adminOnly } from "../middlewares/adminMiddleware.js";
import {
  validateCoupon,
  getAdminCoupons,
  getAdminCouponById,
  createAdminCoupon,
  updateAdminCoupon,
  toggleAdminCouponStatus,
  deleteAdminCoupon,
} from "../controllers/couponController.js";

const router = express.Router();

// Public / Customer checkout route
router.post("/validate", validateCoupon);

// Admin routes
router.get("/admin", authMiddleware, adminOnly, getAdminCoupons);
router.get("/admin/:id", authMiddleware, adminOnly, getAdminCouponById);
router.post("/admin", authMiddleware, adminOnly, createAdminCoupon);
router.put("/admin/:id", authMiddleware, adminOnly, updateAdminCoupon);
router.patch("/admin/:id/toggle", authMiddleware, adminOnly, toggleAdminCouponStatus);
router.delete("/admin/:id", authMiddleware, adminOnly, deleteAdminCoupon);

export default router;
