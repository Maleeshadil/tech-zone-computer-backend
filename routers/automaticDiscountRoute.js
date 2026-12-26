import express from "express";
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

router.post("/evaluate", evaluateCartAutomaticDiscounts);

router.get("/admin", getAdminAutomaticDiscounts);
router.get("/admin/:id", getAdminAutomaticDiscountById);
router.post("/admin", createAdminAutomaticDiscount);
router.put("/admin/:id", updateAdminAutomaticDiscount);
router.patch("/admin/:id/toggle", toggleAdminAutomaticDiscountStatus);
router.delete("/admin/:id", deleteAdminAutomaticDiscount);

export default router;
