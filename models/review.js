import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    reviewType: {
      type: String,
      enum: ["store", "product"],
      default: "store",
      required: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    comment: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },

    adminReply: {
      type: String,
      default: "",
      trim: true,
    },

    repliedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// Prevent duplicate product reviews per customer per order item
reviewSchema.index(
  { userId: 1, orderId: 1, productId: 1 },
  {
    unique: true,
    partialFilterExpression: { reviewType: "product" },
  },
);

// Prevent duplicate store reviews per customer
reviewSchema.index(
  { userId: 1, reviewType: 1 },
  {
    unique: true,
    partialFilterExpression: { reviewType: "store" },
  },
);

const Review = mongoose.model("Review", reviewSchema);
export default Review;
