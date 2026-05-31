import Review from "../models/review";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";

const createReview = asyncHandler(async (req, res) => {
  const { rating, comment, status } = req.body;
  const userId = req.user._id;

  const existingReview = await Review.findOne({
    userId,
  });

  if (existingReview) {
    throw ApiError.badRequest("You have already submitted a review");
  }

  const review = new Review({
    userId,
    rating,
    comment,
    status: "Pending",
  });

  await review.save();

  res
    .status(201)
    .json(ApiResponse.success(review, "Review submitted successfully"));
});

const getApprovedReviews = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10));

  if (page < 1 || limit < 1) {
    throw ApiError.badRequest("Page and limit must be positive integers");
    return;
  }

  if (page > 1 || page > 100) {
    throw ApiError.badRequest("Page must be between 1 and 100");
    return;
  }

  const reviews = await Review.find({ status: "Approved" })
    .populate("userId", "firstName ,lastName, image")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  const total = await Review.countDocuments({ status: "Approved" });

  res
    .status(200)
    .json(
      ApiResponse.paginated(
        reviews,
        page,
        limit,
        total,
        "Reviews retrieved successfully",
      ),
    );
});

const getAllReviews = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10));
  const status = req.query.status;

  if (page < 1 || limit < 1) {
    throw ApiError.badRequest("Page and limit must be positive integers");
    return;
  }

  if (page > 1 || page > 100) {
    throw ApiError.badRequest("Page must be between 1 and 100");
    return;
  }

  const filter = status ? { status } : {};

  const reviews = await Review.find(filter)
    .populate("userId", "firstName, lastName, image")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  const total = await Review.countDocuments(filter);

  res
    .status(200)
    .json(
      ApiResponse.paginated(
        reviews,
        page,
        limit,
        total,
        "Reviews retrieved successfully",
      ),
    );
});

const approveReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  const review = await Review.findByIdAndUpdate(
    reviewId,
    { status: "Approved" },
    { new: true },
  );

  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  res
    .status(200)
    .json(ApiResponse.success(review, "Review approved successfully"));
});

const rejectReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  const review = await Review.findByIdAndUpdate(
    reviewId,
    { status: "Rejected" },
    { new: true },
  );

  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  res
    .status(200)
    .json(ApiResponse.success(review, "Review rejected successfully"));
});

const deleteReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  const review = await Review.findByIdAndDelete(reviewId);

  if (!review) {
    throw ApiError.notFound("Review not found");
  }

  res
    .status(200)
    .json(ApiResponse.success(review, "Review deleted successfully"));
});

const getReviewStats = asyncHandler(async (req, res) => {
  // Aggregate statistics for approved reviews only
  const stats = await Review.aggregate([
    { $match: { status: "Approved" } },

    // Use $facet to run multiple aggregation pipelines in parallel
    {
      $facet: {
        //Calculate overall review statistics
        overview: [
          {
            $group: {
              _id: null, // Group all documents together (no grouping key)
              avgRating: { $avg: "$rating" },
              totalReviews: { $sum: 1 },
            },
          },
        ],

        //Calculate rating distribution (how many 1-star, 2-star, etc.)
        distribution: [
          {
            $group: {
              _id: "$rating", // Group by rating value (1, 2, 3, 4, 5)
              count: { $sum: 1 },
            },
          },
          //Sort by rating in ascending order (1 to 5)
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  // OVERVIEW

  const overview = stats[0].overview[0];

  const averageRating = overview ? Number(overview.avgRating.toFixed(2)) : 0;

  const totalReviews = overview ? overview.totalReviews : 0;

  // DISTRIBUTION RAW

  const raw = stats[0].distribution;

  // Create a complete rating distribution array (1-5 stars) with counts and percentages

    const ratingDistribution = [1, 2, 3, 4, 5].map((star) => {
      // Find the count for this star rating from the aggregation results
      const found = raw.find((d) => d._id === star);
      // If this rating exists in the data, use its count; otherwise default to 0
      const count = found ? found.count : 0;

      return {
        rating: star, // Star rating (1, 2, 3, 4, or 5)
        count, // Number of reviews with this rating
        percentage:
          totalReviews > 0
            ? Number(((count / totalReviews) * 100).toFixed(2)) // If no reviews exist, percentage is 0 (avoid division by zero)
            : 0,
      };
    });

  // RESPONSE
  res.status(200).json(
    ApiResponse.success(
      {
        averageRating,
        totalReviews,
        ratingDistribution,
      },
      "Review stats retrieved successfully",
    ),
  );
});
