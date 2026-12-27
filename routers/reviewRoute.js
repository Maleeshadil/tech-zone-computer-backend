import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
import { adminOnly } from "../middlewares/adminMiddleware.js";
import {
  createReview,
  getApprovedReviews,
  getReviewStats,
  getApprovedProductReviews,
  getEligibleProductsForReview,
  getMyReviews,
  updateMyReview,
  deleteMyReview,
  getAdminReviews,
  updateAdminReviewStatus,
  replyToAdminReview,
  deleteAdminReview,
} from "../controllers/reviewController.js";

const router = express.Router();

// Public routes
router.get("/", getApprovedReviews);
router.get("/stats", getReviewStats);
router.get("/product/:productId", getApprovedProductReviews);

// Customer authenticated routes
router.get("/my-reviews", authMiddleware, getMyReviews);
router.get("/eligible-products", authMiddleware, getEligibleProductsForReview);
router.post("/", authMiddleware, createReview);
router.put("/:reviewId", authMiddleware, updateMyReview);
router.delete("/:reviewId", authMiddleware, deleteMyReview);

// Admin routes
router.get("/admin", authMiddleware, adminOnly, getAdminReviews);
router.patch(
  "/admin/:reviewId/status",
  authMiddleware,
  adminOnly,
  updateAdminReviewStatus,
);
router.patch(
  "/admin/:reviewId/reply",
  authMiddleware,
  adminOnly,
  replyToAdminReview,
);
router.delete("/admin/:reviewId", authMiddleware, adminOnly, deleteAdminReview);

export default router;
