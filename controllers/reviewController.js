import mongoose from "mongoose";
import Review from "../models/review.js";
import Order from "../models/order.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import { broadcastRealtimeEvent } from "../utils/realtimeEvents.js";

// Rule 7: Validate rating strictly on the server (integer 1..5)
const validateServerRating = (rawRating) => {
  const num = Number(rawRating);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    throw ApiError.badRequest("Rating must be a whole number between 1 and 5");
  }
  return num;
};

// POST /api/reviews (Store or Product Review)
const createReview = asyncHandler(async (req, res) => {
  const { reviewType = "store", orderId, productId, rating, comment } = req.body;
  const userId = req.user._id;

  if (!["store", "product"].includes(reviewType)) {
    throw ApiError.badRequest("Invalid review type");
  }

  const validRating = validateServerRating(rating);
  const trimmedComment = String(comment || "").trim();
  if (!trimmedComment) {
    throw ApiError.badRequest("Please enter your review comment");
  }

  if (reviewType === "product") {
    // Rule 2: Verify purchase via both orderId and productId references
    if (
      !mongoose.Types.ObjectId.isValid(orderId) ||
      !mongoose.Types.ObjectId.isValid(productId)
    ) {
      throw ApiError.badRequest("Valid order and product references are required");
    }

    const order = await Order.findById(orderId).lean();
    if (!order) {
      throw ApiError.notFound("Order not found");
    }

    const userEmail = String(req.user.email || "").toLowerCase();
    const orderEmail = String(order.shippingInfo?.email || "").toLowerCase();
    const ownsOrder =
      (order.user && String(order.user) === String(userId)) ||
      (userEmail && orderEmail && userEmail === orderEmail);

    if (!ownsOrder) {
      throw ApiError.forbidden("You can only review products from your own orders");
    }

    // Rule 3: Check on backend that order is Delivered
    if (order.status !== "Delivered") {
      throw ApiError.badRequest(
        "Product reviews can only be submitted after the order is delivered",
      );
    }

    // Rule 2: Verify product exists in that order's items
    const purchasedItem = (order.items || []).find(
      (item) => String(item.productId) === String(productId),
    );
    if (!purchasedItem) {
      throw ApiError.badRequest("This product was not part of the specified order");
    }

    // Rule 1 & Rule 5: Check duplicate per customer per order item
    const existing = await Review.findOne({
      userId,
      orderId,
      productId,
      reviewType: "product",
    });
    if (existing) {
      throw ApiError.badRequest(
        "You have already submitted a review for this ordered item",
      );
    }

    try {
      const review = await Review.create({
        reviewType: "product",
        userId,
        orderId,
        productId,
        rating: validRating,
        comment: trimmedComment,
        status: "Pending",
      });

      return res
        .status(201)
        .json(
          ApiResponse.success(
            review,
            "Product review submitted! It will appear after admin approval.",
          ),
        );
    } catch (err) {
      if (err?.code === 11000) {
        throw ApiError.badRequest(
          "You have already submitted a review for this ordered item",
        );
      }
      throw err;
    }
  }

  // Store Review
  const existingStoreReview = await Review.findOne({
    userId,
    reviewType: "store",
  });
  if (existingStoreReview) {
    throw ApiError.badRequest("You have already submitted a store review");
  }

  try {
    const review = await Review.create({
      reviewType: "store",
      userId,
      rating: validRating,
      comment: trimmedComment,
      status: "Pending",
    });

    return res
      .status(201)
      .json(
        ApiResponse.success(
          review,
          "Store review submitted! It will appear after admin approval.",
        ),
      );
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.badRequest("You have already submitted a store review");
    }
    throw err;
  }
});

// GET /api/reviews (Approved Store Reviews for CustomerReview & TestimonialsSection)
const getApprovedReviews = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 10));
  const ratingFilter = req.query.rating ? Number(req.query.rating) : null;
  const sortOrder = req.query.sort === "oldest" ? 1 : -1;

  if (page < 1 || page > 100) {
    throw ApiError.badRequest("Page must be between 1 and 100");
  }

  const filter = { reviewType: "store", status: "Approved" };
  if (ratingFilter && ratingFilter >= 1 && ratingFilter <= 5) {
    filter.rating = ratingFilter;
  }

  const reviews = await Review.find(filter)
    .populate("userId", "firstName lastName image")
    .sort({ createdAt: sortOrder })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  const total = await Review.countDocuments(filter);

  res
    .status(200)
    .json(
      ApiResponse.paginated(
        reviews,
        page,
        limit,
        total,
        "Store reviews retrieved successfully",
      ),
    );
});

// GET /api/reviews/stats (Store Review Stats)
const getReviewStats = asyncHandler(async (req, res) => {
  const stats = await Review.aggregate([
    { $match: { reviewType: "store", status: "Approved" } },
    {
      $facet: {
        overview: [
          {
            $group: {
              _id: null,
              avgRating: { $avg: "$rating" },
              totalReviews: { $sum: 1 },
            },
          },
        ],
        distribution: [
          {
            $group: {
              _id: "$rating",
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  const overview = stats[0]?.overview?.[0];
  const averageRating = overview ? Number(overview.avgRating.toFixed(1)) : 0;
  const totalReviews = overview ? overview.totalReviews : 0;
  const raw = stats[0]?.distribution || [];

  const ratingDistribution = [5, 4, 3, 2, 1].map((star) => {
    const found = raw.find((d) => d._id === star);
    const count = found ? found.count : 0;
    return {
      rating: star,
      count,
      percentage:
        totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0,
    };
  });

  const positiveCount = [4, 5].reduce((sum, star) => {
    const found = raw.find((d) => d._id === star);
    return sum + (found ? found.count : 0);
  }, 0);
  const recommendPercentage =
    totalReviews > 0 ? Math.round((positiveCount / totalReviews) * 100) : 0;

  res.status(200).json(
    ApiResponse.success(
      {
        averageRating,
        totalReviews,
        recommendPercentage,
        ratingDistribution,
      },
      "Review stats retrieved successfully",
    ),
  );
});

// Rule 6: GET /api/reviews/product/:productId (Approved Product Reviews ONLY)
const getApprovedProductReviews = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw ApiError.badRequest("Invalid product ID");
  }

  const filter = {
    reviewType: "product",
    productId: new mongoose.Types.ObjectId(productId),
    status: "Approved",
  };

  const reviews = await Review.find(filter)
    .populate("userId", "firstName lastName image")
    .sort({ createdAt: -1 })
    .lean();

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            totalReviews
          ).toFixed(1),
        )
      : 0;

  return res.status(200).json(
    ApiResponse.success(
      {
        reviews,
        totalReviews,
        averageRating,
      },
      "Product reviews retrieved successfully",
    ),
  );
});

// GET /api/reviews/eligible-products (Delivered order items for current user)
const getEligibleProductsForReview = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const email = String(req.user.email || "").trim().toLowerCase();

  const orderFilter = email
    ? { status: "Delivered", $or: [{ user: userId }, { "shippingInfo.email": email }] }
    : { status: "Delivered", user: userId };

  const [deliveredOrders, existingReviews] = await Promise.all([
    Order.find(orderFilter)
      .sort({ deliveredAt: -1, createdAt: -1 })
      .select("_id orderNumber deliveredAt updatedAt orderDate items")
      .lean(),
    Review.find({ userId, reviewType: "product" })
      .select("orderId productId")
      .lean(),
  ]);

  const reviewedSet = new Set(
    existingReviews.map((r) => `${String(r.orderId)}:${String(r.productId)}`),
  );

  const eligibleItems = [];
  for (const order of deliveredOrders) {
    for (const item of order.items || []) {
      if (!mongoose.Types.ObjectId.isValid(item.productId)) continue;
      const key = `${String(order._id)}:${String(item.productId)}`;
      eligibleItems.push({
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        deliveredAt: order.deliveredAt || order.updatedAt || order.orderDate,
        productId: String(item.productId),
        productName: item.name,
        productImage: item.image,
        alreadyReviewed: reviewedSet.has(key),
      });
    }
  }

  return res
    .status(200)
    .json(
      ApiResponse.success(
        eligibleItems,
        "Eligible delivered products retrieved successfully",
      ),
    );
});

// GET /api/reviews/my-reviews (Customer's own reviews)
const getMyReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ userId: req.user._id })
    .populate("productId", "name images")
    .populate("orderId", "orderNumber")
    .sort({ createdAt: -1 })
    .lean();

  return res
    .status(200)
    .json(ApiResponse.success(reviews, "Your reviews retrieved successfully"));
});

// Rule 4: PUT /api/reviews/:reviewId (Customer updates own review)
const updateMyReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw ApiError.badRequest("Invalid review ID");
  }

  const review = await Review.findById(reviewId);
  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  if (String(review.userId) !== String(req.user._id)) {
    throw ApiError.forbidden("You can only edit your own reviews");
  }

  const validRating = validateServerRating(req.body.rating);
  const trimmedComment = String(req.body.comment || "").trim();
  if (!trimmedComment) {
    throw ApiError.badRequest("Please enter your review comment");
  }

  review.rating = validRating;
  review.comment = trimmedComment;
  review.status = "Pending";
  await review.save();

  return res
    .status(200)
    .json(
      ApiResponse.success(
        review,
        "Review updated! It will be visible again after admin approval.",
      ),
    );
});

// Rule 4: DELETE /api/reviews/:reviewId (Customer deletes own review)
const deleteMyReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw ApiError.badRequest("Invalid review ID");
  }

  const review = await Review.findById(reviewId);
  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  if (String(review.userId) !== String(req.user._id)) {
    throw ApiError.forbidden("You can only delete your own reviews");
  }

  await review.deleteOne();

  return res
    .status(200)
    .json(ApiResponse.success(null, "Review deleted successfully"));
});

// ADMIN: GET /api/reviews/admin
const getAdminReviews = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 5,
    search = "",
    reviewType = "all",
    rating = "all",
    status = "all",
    fromDate = "",
    toDate = "",
  } = req.query;

  const allReviews = await Review.find({})
    .populate("userId", "firstName lastName email image")
    .populate("productId", "name images productId")
    .sort({ createdAt: -1 })
    .lean();

  const total = allReviews.length;
  const positiveCount = allReviews.filter((r) => Number(r.rating) >= 4).length;
  const negativeCount = allReviews.filter((r) => Number(r.rating) < 4).length;
  const respondedCount = allReviews.filter(
    (r) => String(r.adminReply || "").trim().length > 0,
  ).length;

  const stats = {
    total,
    positivePct: total > 0 ? Math.round((positiveCount / total) * 100) : 0,
    negativePct: total > 0 ? Math.round((negativeCount / total) * 100) : 0,
    respondedPct: total > 0 ? Math.round((respondedCount / total) * 100) : 0,
    productCount: allReviews.filter((r) => r.reviewType === "product").length,
    storeCount: allReviews.filter((r) => r.reviewType === "store").length,
    approvedCount: allReviews.filter((r) => r.status === "Approved").length,
    pendingCount: allReviews.filter((r) => r.status === "Pending").length,
    rejectedCount: allReviews.filter((r) => r.status === "Rejected").length,
    ratingBreakdown: [5, 4, 3, 2, 1].map((star) => {
      const count = allReviews.filter((r) => Number(r.rating) === star).length;
      return {
        rating: star,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    }),
  };

  const q = String(search || "").trim().toLowerCase();
  const fromMs = fromDate ? new Date(fromDate).setHours(0, 0, 0, 0) : null;
  const toMs = toDate ? new Date(toDate).setHours(23, 59, 59, 999) : null;

  const filtered = allReviews.filter((r) => {
    if (reviewType !== "all" && r.reviewType !== reviewType) return false;
    if (rating !== "all" && Number(r.rating) !== Number(rating)) return false;
    if (status !== "all" && r.status !== status) return false;

    if (fromMs !== null || toMs !== null) {
      const t = new Date(r.createdAt).getTime();
      if (fromMs !== null && t < fromMs) return false;
      if (toMs !== null && t > toMs) return false;
    }

    if (!q) return true;
    const customerName =
      `${r.userId?.firstName || ""} ${r.userId?.lastName || ""}`.toLowerCase();
    const customerEmail = (r.userId?.email || "").toLowerCase();
    const productName = (r.productId?.name || "").toLowerCase();
    const commentText = (r.comment || "").toLowerCase();
    return (
      customerName.includes(q) ||
      customerEmail.includes(q) ||
      productName.includes(q) ||
      commentText.includes(q)
    );
  });

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 5));
  const filteredTotal = filtered.length;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const paginated = filtered.slice(start, start + limitNum);

  return res.status(200).json({
    success: true,
    message: "Admin reviews retrieved successfully",
    data: paginated,
    stats,
    pagination: {
      page: safePage,
      limit: limitNum,
      total: filteredTotal,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
  });
});

// ADMIN: PATCH /api/reviews/admin/:reviewId/status
const updateAdminReviewStatus = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  const { status } = req.body;

  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw ApiError.badRequest("Invalid review ID");
  }
  if (!["Pending", "Approved", "Rejected"].includes(status)) {
    throw ApiError.badRequest("Invalid review status");
  }

  const review = await Review.findByIdAndUpdate(
    reviewId,
    { $set: { status } },
    { returnDocument: "after" },
  )
    .populate("userId", "firstName lastName email image")
    .populate("productId", "name images productId");

  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  broadcastRealtimeEvent("reviews:updated", {
    reviewType: review.reviewType,
    productId: review.productId ? String(review.productId) : null,
  });

  return res
    .status(200)
    .json(ApiResponse.success(review, `Review marked as ${status}`));
});

// ADMIN: PATCH /api/reviews/admin/:reviewId/reply
const replyToAdminReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  const { adminReply } = req.body;

  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw ApiError.badRequest("Invalid review ID");
  }
  const trimmed = String(adminReply || "").trim();
  if (!trimmed) {
    throw ApiError.badRequest("Reply message cannot be empty");
  }

  const review = await Review.findByIdAndUpdate(
    reviewId,
    { $set: { adminReply: trimmed, repliedAt: new Date() } },
    { returnDocument: "after" },
  )
    .populate("userId", "firstName lastName email image")
    .populate("productId", "name images productId");

  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  broadcastRealtimeEvent("reviews:updated", {
    reviewType: review.reviewType,
    productId: review.productId ? String(review.productId) : null,
  });

  return res
    .status(200)
    .json(ApiResponse.success(review, "Reply saved successfully"));
});

// ADMIN: DELETE /api/reviews/admin/:reviewId
const deleteAdminReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw ApiError.badRequest("Invalid review ID");
  }

  const review = await Review.findByIdAndDelete(reviewId);
  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  broadcastRealtimeEvent("reviews:updated", {
    reviewType: review.reviewType,
    productId: review.productId ? String(review.productId) : null,
  });

  return res
    .status(200)
    .json(ApiResponse.success(null, "Review deleted successfully"));
});

export {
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
};
