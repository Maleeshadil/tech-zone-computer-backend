import mongoose from "mongoose";

const automaticDiscountSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    discountType: {
      type: String,
      enum: ["percentage", "fixed"],
      default: "percentage",
    },
    discountValue: {
      type: Number,
      required: true,
      min: 0,
    },
    appliesTo: {
      type: String,
      enum: ["products", "categories", "orders", "customers"],
      default: "products",
    },
    selectedProducts: {
      type: [String],
      default: [],
    },
    selectedCategories: {
      type: [String],
      default: [],
    },
    minimumPurchase: {
      type: Number,
      default: 0,
      min: 0,
    },
    maximumDiscount: {
      type: Number,
      default: null,
      min: 0,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    priority: {
      type: String,
      enum: ["High", "Medium", "Normal", "Low"],
      default: "Normal",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Business Rule 2: Allow applying when product already has a sale/labelled price discount
    applyToDiscountedProducts: {
      type: Boolean,
      default: false,
    },
    // Business Rule 3: Allow stacking multiple automatic discounts together
    allowStacking: {
      type: Boolean,
      default: false,
    },
    // Business Rule 4: Conflict resolution when multiple discounts match the same product
    conflictStrategy: {
      type: String,
      enum: ["highest_discount", "priority"],
      default: "highest_discount",
    },
  },
  { timestamps: true },
);

const AutomaticDiscount = mongoose.model(
  "AutomaticDiscount",
  automaticDiscountSchema,
);

export default AutomaticDiscount;
