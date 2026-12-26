import mongoose from "mongoose";
import Coupon from "../models/coupon.js";
import Order from "../models/order.js";
import Product from "../models/product.js";
import ApiError from "./apiError.js";

export const validateAndCalculateCoupon = async ({
  code,
  items = [],
  user = null,
  email = "",
}) => {
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) {
    throw ApiError.badRequest("Please enter a coupon code");
  }

  const coupon = await Coupon.findOne({ code: normalizedCode });
  if (!coupon) {
    throw ApiError.notFound("Invalid coupon code");
  }

  if (!coupon.isActive) {
    throw ApiError.badRequest("This coupon is currently inactive");
  }

  const now = new Date();
  const start = new Date(coupon.startDate);
  start.setHours(0, 0, 0, 0);

  const expiry = new Date(coupon.expiryDate);
  expiry.setHours(23, 59, 59, 999);

  if (now < start) {
    throw ApiError.badRequest("This coupon is not active yet");
  }
  if (now > expiry) {
    throw ApiError.badRequest("This coupon has expired");
  }

  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    throw ApiError.badRequest("This coupon has reached its usage limit");
  }

  if (coupon.perUserLimit) {
    const userConditions = [];
    if (user?._id) userConditions.push({ user: user._id });
    const normalizedEmail = String(email || user?.email || "")
      .trim()
      .toLowerCase();
    if (normalizedEmail) {
      userConditions.push({ "shippingInfo.email": normalizedEmail });
    }

    if (userConditions.length > 0) {
      const userUsageCount = await Order.countDocuments({
        couponCode: normalizedCode,
        status: { $ne: "Cancelled" },
        $or: userConditions,
      });
      if (userUsageCount >= coupon.perUserLimit) {
        throw ApiError.badRequest(
          "You have reached the usage limit for this coupon",
        );
      }
    }
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw ApiError.badRequest("Cart items are required to apply a coupon");
  }

  // Enrich items with DB category/brand/productId for restriction checks
  const objectIds = items
    .map((item) => String(item.productId || item.id || item._id || ""))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  const productDocs = objectIds.length
    ? await Product.find({ _id: { $in: objectIds } })
        .select("_id productId category brand price")
        .lean()
    : [];

  const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

  let totalSubtotal = 0;
  let eligibleSubtotal = 0;

  const allowedCats = new Set(
    (coupon.restrictedCategories || []).map((c) => c.trim().toLowerCase()),
  );
  const allowedBrands = new Set(
    (coupon.restrictedBrands || []).map((b) => b.trim().toLowerCase()),
  );
  const allowedProducts = new Set(
    (coupon.restrictedProducts || []).map((id) => String(id).trim()),
  );

  for (const item of items) {
    const rawId = String(item.productId || item.id || item._id || "");
    const dbProduct = productMap.get(rawId);
    const qty = Math.max(1, parseInt(item.qty, 10) || 1);
    const price = Number(item.price ?? dbProduct?.price ?? 0);
    const lineTotal = price * qty;
    totalSubtotal += lineTotal;

    if (coupon.restrictionType === "all") {
      eligibleSubtotal += lineTotal;
    } else if (coupon.restrictionType === "categories") {
      const cat = String(
        dbProduct?.category || item.category || "",
      )
        .trim()
        .toLowerCase();
      if (cat && allowedCats.has(cat)) {
        eligibleSubtotal += lineTotal;
      }
    } else if (coupon.restrictionType === "brands") {
      const brand = String(dbProduct?.brand || item.brand || "")
        .trim()
        .toLowerCase();
      if (brand && allowedBrands.has(brand)) {
        eligibleSubtotal += lineTotal;
      }
    } else if (coupon.restrictionType === "products") {
      if (
        allowedProducts.has(rawId) ||
        (dbProduct?.productId && allowedProducts.has(String(dbProduct.productId)))
      ) {
        eligibleSubtotal += lineTotal;
      }
    }
  }

  if (totalSubtotal < coupon.minimumOrder) {
    throw ApiError.badRequest(
      `Minimum order of Rs. ${Number(coupon.minimumOrder).toLocaleString()} is required for this coupon`,
    );
  }

  if (eligibleSubtotal <= 0) {
    throw ApiError.badRequest(
      "This coupon is not applicable to the items in your order",
    );
  }

  let discountAmount = 0;
  if (coupon.discountType === "percentage") {
    discountAmount = Math.round((eligibleSubtotal * coupon.discountValue) / 100);
    if (coupon.maximumDiscount && coupon.maximumDiscount > 0) {
      discountAmount = Math.min(discountAmount, coupon.maximumDiscount);
    }
  } else {
    discountAmount = Math.min(coupon.discountValue, eligibleSubtotal);
  }

  discountAmount = Math.max(0, Math.min(discountAmount, totalSubtotal));

  return {
    coupon,
    discountAmount,
    eligibleSubtotal,
    totalSubtotal,
  };
};
