import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Coupon from "../models/coupon.js";
import User from "../models/user.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { validateAndCalculateCoupon } from "../utils/couponHelper.js";

const getOptionalUser = async (req) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return await User.findById(decoded.id).select("-password");
  } catch {
    return null;
  }
};

const computeDisplayStatus = (coupon) => {
  const now = new Date();
  const expiry = new Date(coupon.expiryDate);
  expiry.setHours(23, 59, 59, 999);
  if (now > expiry) return "Expired";
  return coupon.isActive ? "Active" : "Inactive";
};

// POST /api/coupons/validate (Customer checkout validation)
export const validateCoupon = asyncHandler(async (req, res) => {
  const { code, items = [], email = "" } = req.body;
  const user = await getOptionalUser(req);

  const { coupon, discountAmount, eligibleSubtotal } =
    await validateAndCalculateCoupon({
      code,
      items,
      user,
      email,
    });

  return res.status(200).json(
    ApiResponse.success(
      {
        code: coupon.code,
        name: coupon.name,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        maximumDiscount: coupon.maximumDiscount,
        minimumOrder: coupon.minimumOrder,
        discountAmount,
        eligibleSubtotal,
      },
      `Coupon ${coupon.code} applied!`,
    ),
  );
});

// GET /api/coupons/admin
export const getAdminCoupons = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 8,
    search = "",
    status = "all",
    all = "false",
  } = req.query;

  const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
  const enriched = coupons.map((c) => ({
    ...c,
    displayStatus: computeDisplayStatus(c),
  }));

  const q = String(search || "").trim().toLowerCase();
  const filtered = enriched.filter((c) => {
    if (status !== "all" && c.displayStatus !== status) {
      return false;
    }
    if (!q) return true;
    return (
      (c.name || "").toLowerCase().includes(q) ||
      (c.code || "").toLowerCase().includes(q)
    );
  });

  if (all === "true") {
    return res
      .status(200)
      .json(ApiResponse.success(filtered, "Coupons fetched successfully"));
  }

  const stats = {
    total: enriched.length,
    active: enriched.filter((c) => c.displayStatus === "Active").length,
    expired: enriched.filter((c) => c.displayStatus === "Expired").length,
    inactive: enriched.filter((c) => c.displayStatus === "Inactive").length,
  };

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 8));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const paginated = filtered.slice(start, start + limitNum);

  return res.status(200).json({
    success: true,
    message: "Coupons fetched successfully",
    data: paginated,
    stats,
    pagination: {
      page: safePage,
      limit: limitNum,
      total,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
  });
});

// GET /api/coupons/admin/:id
export const getAdminCouponById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid coupon ID");
  }
  const coupon = await Coupon.findById(id).lean();
  if (!coupon) {
    throw ApiError.notFound("Coupon not found");
  }
  return res.status(200).json(
    ApiResponse.success(
      { ...coupon, displayStatus: computeDisplayStatus(coupon) },
      "Coupon fetched successfully",
    ),
  );
});

// POST /api/coupons/admin
export const createAdminCoupon = asyncHandler(async (req, res) => {
  const {
    name,
    code,
    discountType = "percentage",
    discountValue,
    minimumOrder = 0,
    maximumDiscount = null,
    startDate,
    expiryDate,
    usageLimit = null,
    perUserLimit = null,
    isActive = true,
    restrictionType = "all",
    restrictedCategories = [],
    restrictedProducts = [],
    restrictedBrands = [],
  } = req.body;

  if (!String(name || "").trim()) {
    throw ApiError.badRequest("Coupon name is required");
  }
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) {
    throw ApiError.badRequest("Coupon code is required");
  }

  const existing = await Coupon.findOne({ code: normalizedCode });
  if (existing) {
    throw ApiError.badRequest("A coupon with this code already exists");
  }

  const val = Number(discountValue);
  if (!Number.isFinite(val) || val <= 0) {
    throw ApiError.badRequest("Discount value must be greater than 0");
  }
  if (discountType === "percentage" && val > 100) {
    throw ApiError.badRequest("Percentage discount cannot exceed 100%");
  }

  if (!startDate || !expiryDate) {
    throw ApiError.badRequest("Start date and expiry date are required");
  }
  if (new Date(expiryDate) < new Date(startDate)) {
    throw ApiError.badRequest("Expiry date must be after start date");
  }

  const coupon = await Coupon.create({
    name: String(name).trim(),
    code: normalizedCode,
    discountType,
    discountValue: val,
    minimumOrder: Math.max(0, Number(minimumOrder || 0)),
    maximumDiscount:
      maximumDiscount !== null && maximumDiscount !== ""
        ? Math.max(0, Number(maximumDiscount))
        : null,
    startDate: new Date(startDate),
    expiryDate: new Date(expiryDate),
    usageLimit:
      usageLimit !== null && usageLimit !== ""
        ? Math.max(1, parseInt(usageLimit, 10))
        : null,
    perUserLimit:
      perUserLimit !== null && perUserLimit !== ""
        ? Math.max(1, parseInt(perUserLimit, 10))
        : null,
    isActive: Boolean(isActive),
    restrictionType,
    restrictedCategories: Array.isArray(restrictedCategories)
      ? restrictedCategories
      : [],
    restrictedProducts: Array.isArray(restrictedProducts)
      ? restrictedProducts
      : [],
    restrictedBrands: Array.isArray(restrictedBrands) ? restrictedBrands : [],
  });

  return res
    .status(201)
    .json(ApiResponse.success(coupon, "Coupon created successfully"));
});

// PUT /api/coupons/admin/:id
export const updateAdminCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid coupon ID");
  }

  const {
    name,
    code,
    discountType,
    discountValue,
    minimumOrder,
    maximumDiscount,
    startDate,
    expiryDate,
    usageLimit,
    perUserLimit,
    isActive,
    restrictionType,
    restrictedCategories,
    restrictedProducts,
    restrictedBrands,
  } = req.body;

  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw ApiError.notFound("Coupon not found");
  }

  const normalizedCode = String(code || coupon.code).trim().toUpperCase();
  if (normalizedCode !== coupon.code) {
    const dup = await Coupon.findOne({
      code: normalizedCode,
      _id: { $ne: id },
    });
    if (dup) {
      throw ApiError.badRequest("Another coupon already uses this code");
    }
  }

  const nextType = discountType || coupon.discountType;
  const val = Number(discountValue ?? coupon.discountValue);
  if (!Number.isFinite(val) || val <= 0) {
    throw ApiError.badRequest("Discount value must be greater than 0");
  }
  if (nextType === "percentage" && val > 100) {
    throw ApiError.badRequest("Percentage discount cannot exceed 100%");
  }

  const nextStart = startDate ? new Date(startDate) : coupon.startDate;
  const nextExpiry = expiryDate ? new Date(expiryDate) : coupon.expiryDate;
  if (nextExpiry < nextStart) {
    throw ApiError.badRequest("Expiry date must be after start date");
  }

  coupon.name = String(name ?? coupon.name).trim();
  coupon.code = normalizedCode;
  coupon.discountType = nextType;
  coupon.discountValue = val;
  coupon.minimumOrder = Math.max(0, Number(minimumOrder ?? coupon.minimumOrder));
  coupon.maximumDiscount =
    maximumDiscount !== null && maximumDiscount !== ""
      ? Math.max(0, Number(maximumDiscount))
      : null;
  coupon.startDate = nextStart;
  coupon.expiryDate = nextExpiry;
  coupon.usageLimit =
    usageLimit !== null && usageLimit !== ""
      ? Math.max(1, parseInt(usageLimit, 10))
      : null;
  coupon.perUserLimit =
    perUserLimit !== null && perUserLimit !== ""
      ? Math.max(1, parseInt(perUserLimit, 10))
      : null;
  if (isActive !== undefined) coupon.isActive = Boolean(isActive);
  if (restrictionType) coupon.restrictionType = restrictionType;
  if (Array.isArray(restrictedCategories)) {
    coupon.restrictedCategories = restrictedCategories;
  }
  if (Array.isArray(restrictedProducts)) {
    coupon.restrictedProducts = restrictedProducts;
  }
  if (Array.isArray(restrictedBrands)) {
    coupon.restrictedBrands = restrictedBrands;
  }

  await coupon.save();

  return res
    .status(200)
    .json(ApiResponse.success(coupon, "Coupon updated successfully"));
});

// PATCH /api/coupons/admin/:id/toggle
export const toggleAdminCouponStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid coupon ID");
  }

  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw ApiError.notFound("Coupon not found");
  }

  coupon.isActive = !coupon.isActive;
  await coupon.save();

  return res
    .status(200)
    .json(
      ApiResponse.success(
        coupon,
        `Coupon ${coupon.isActive ? "activated" : "deactivated"}`,
      ),
    );
});

// DELETE /api/coupons/admin/:id
export const deleteAdminCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid coupon ID");
  }

  const deleted = await Coupon.findByIdAndDelete(id);
  if (!deleted) {
    throw ApiError.notFound("Coupon not found");
  }

  return res
    .status(200)
    .json(ApiResponse.success({}, "Coupon deleted successfully"));
});
