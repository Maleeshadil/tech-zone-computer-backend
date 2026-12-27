import express from "express";
import authMiddleware from "../middlewares/authMiddleware.js";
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
router.get("/admin", getAdminReviews);
router.patch("/admin/:reviewId/status", updateAdminReviewStatus);
router.patch("/admin/:reviewId/reply", replyToAdminReview);
router.delete("/admin/:reviewId", deleteAdminReview);

export default router;
