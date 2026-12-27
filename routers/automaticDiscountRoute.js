import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import { adminOnly } from "../middlewares/adminMiddleware.js";
import {
  evaluateCartAutomaticDiscounts,
  getAdminAutomaticDiscounts,
  getAdminAutomaticDiscountById,
  createAdminAutomaticDiscount,
  updateAdminAutomaticDiscount,
  toggleAdminAutomaticDiscountStatus,
  deleteAdminAutomaticDiscount,
} from "../controllers/automaticDiscountController.js";

const router = express.Router();

// Public / Customer checkout route
router.post("/evaluate", evaluateCartAutomaticDiscounts);

// Admin routes
router.get("/admin", authMiddleware, adminOnly, getAdminAutomaticDiscounts);
router.get("/admin/:id", authMiddleware, adminOnly, getAdminAutomaticDiscountById);
router.post("/admin", authMiddleware, adminOnly, createAdminAutomaticDiscount);
router.put("/admin/:id", authMiddleware, adminOnly, updateAdminAutomaticDiscount);
router.patch(
  "/admin/:id/toggle",
  authMiddleware,
  adminOnly,
  toggleAdminAutomaticDiscountStatus,
);
router.delete("/admin/:id", authMiddleware, adminOnly, deleteAdminAutomaticDiscount);

export default router;
