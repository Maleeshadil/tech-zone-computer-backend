import express from "express";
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

router.post("/validate", validateCoupon);

router.get("/admin", getAdminCoupons);
router.get("/admin/:id", getAdminCouponById);
router.post("/admin", createAdminCoupon);
router.put("/admin/:id", updateAdminCoupon);
router.patch("/admin/:id/toggle", toggleAdminCouponStatus);
router.delete("/admin/:id", deleteAdminCoupon);

export default router;
