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

export default router;
