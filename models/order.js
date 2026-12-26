import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      default: "/images/default-product-01.png",
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    shippingInfo: {
      firstName: { type: String, required: true, trim: true },
      lastName: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true, lowercase: true },
      phone: { type: String, required: true, trim: true },
      streetAddress: { type: String, required: true, trim: true },
      apartment: { type: String, default: "", trim: true },
      city: { type: String, required: true, trim: true },
      postalCode: { type: String, required: true, trim: true },
      district: { type: String, required: true, trim: true },
      notes: { type: String, default: "", trim: true },
    },
    deliveryMethod: {
      id: { type: String, enum: ["standard", "express"], default: "standard" },
      label: { type: String, default: "Standard Delivery" },
      eta: { type: String, default: "2-3 working days" },
      price: { type: Number, default: 490 },
    },
    paymentMethod: {
      type: String,
      enum: ["card", "ezcash", "bank", "cod"],
      required: true,
    },
    paymentSummary: {
      label: { type: String, default: "Credit / Debit Card" },
      brand: { type: String, default: "" },
      maskedCard: { type: String, default: "" },
      cardHolder: { type: String, default: "" },
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "Order must contain at least one item",
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    couponCode: {
      type: String,
      default: "",
      trim: true,
      uppercase: true,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    automaticDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },
    appliedAutomaticDiscounts: {
      type: [
        {
          id: { type: String, default: "" },
          name: { type: String, default: "" },
          amount: { type: Number, default: 0 },
        },
      ],
      default: [],
    },
    deliveryFee: {
      type: Number,
      required: true,
      min: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: [
        "Order Confirmed",
        "Pending",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
      ],
      default: "Order Confirmed",
    },
    orderDate: {
      type: Date,
      default: Date.now,
    },
    estimatedDeliveryStart: {
      type: Date,
      required: true,
    },
    estimatedDeliveryEnd: {
      type: Date,
      required: true,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    reviewRequestSent: {
      type: Boolean,
      default: false,
    },
    reviewRequestSentAt: {
      type: Date,
      default: null,
    },
    emailSent: {
      type: Boolean,
      default: false,
    },
    adminRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

const Order = mongoose.model("Order", orderSchema);

export default Order;

