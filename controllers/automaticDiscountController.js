import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import AutomaticDiscount from "../models/automaticDiscount.js";
import User from "../models/user.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { evaluateAutomaticDiscounts } from "../utils/automaticDiscountHelper.js";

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

const computeDisplayStatus = (discount) => {
  const now = new Date();
  const start = new Date(discount.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(discount.endDate);
  end.setHours(23, 59, 59, 999);

  if (now > end) return "Expired";
  if (!discount.isActive) return "Inactive";
  if (now < start) return "Scheduled";
  return "Active";
};

// POST /api/automatic-discounts/evaluate
export const evaluateCartAutomaticDiscounts = asyncHandler(async (req, res) => {
  const { items = [], subtotal = null } = req.body;
  const user = await getOptionalUser(req);

  const result = await evaluateAutomaticDiscounts({
    items,
    user,
    subtotal,
  });

  return res
    .status(200)
    .json(ApiResponse.success(result, "Automatic discounts evaluated"));
});

// GET /api/automatic-discounts/admin
export const getAdminAutomaticDiscounts = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 6,
    search = "",
    status = "all",
    all = "false",
  } = req.query;

  const discounts = await AutomaticDiscount.find({})
    .sort({ createdAt: -1 })
    .lean();

  const enriched = discounts.map((d) => ({
    ...d,
    displayStatus: computeDisplayStatus(d),
  }));

  const stats = {
    total: enriched.length,
    active: enriched.filter((d) => d.displayStatus === "Active").length,
    scheduled: enriched.filter((d) => d.displayStatus === "Scheduled").length,
    expired: enriched.filter((d) => d.displayStatus === "Expired").length,
    inactive: enriched.filter((d) => d.displayStatus === "Inactive").length,
  };

  const q = String(search || "").trim().toLowerCase();
  const filtered = enriched.filter((d) => {
    if (status !== "all" && d.displayStatus !== status) {
      return false;
    }
    if (!q) return true;
    return (
      (d.name || "").toLowerCase().includes(q) ||
      (d.appliesTo || "").toLowerCase().includes(q) ||
      (d.priority || "").toLowerCase().includes(q)
    );
  });

  if (all === "true") {
    return res
      .status(200)
      .json(
        ApiResponse.success(
          filtered,
          "Automatic discounts fetched successfully",
        ),
      );
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 6));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const paginated = filtered.slice(start, start + limitNum);

  return res.status(200).json({
    success: true,
    message: "Automatic discounts fetched successfully",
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

// GET /api/automatic-discounts/admin/:id
export const getAdminAutomaticDiscountById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid automatic discount ID");
  }
  const discount = await AutomaticDiscount.findById(id).lean();
  if (!discount) {
    throw ApiError.notFound("Automatic discount not found");
  }
  return res.status(200).json(
    ApiResponse.success(
      { ...discount, displayStatus: computeDisplayStatus(discount) },
      "Automatic discount fetched successfully",
    ),
  );
});

// POST /api/automatic-discounts/admin
export const createAdminAutomaticDiscount = asyncHandler(async (req, res) => {
  const {
    name,
    discountType = "percentage",
    discountValue,
    appliesTo = "products",
    selectedProducts = [],
    selectedCategories = [],
    minimumPurchase = 0,
    maximumDiscount = null,
    startDate,
    endDate,
    priority = "Normal",
    isActive = true,
    applyToDiscountedProducts = false,
    allowStacking = false,
    conflictStrategy = "highest_discount",
  } = req.body;

  if (!String(name || "").trim()) {
    throw ApiError.badRequest("Discount name is required");
  }

  const val = Number(discountValue);
  if (!Number.isFinite(val) || val <= 0) {
    throw ApiError.badRequest("Discount value must be greater than 0");
  }
  if (discountType === "percentage" && val > 100) {
    throw ApiError.badRequest("Percentage discount cannot exceed 100%");
  }

  if (!startDate || !endDate) {
    throw ApiError.badRequest("Start date and end date are required");
  }
  if (new Date(endDate) < new Date(startDate)) {
    throw ApiError.badRequest("End date must be after start date");
  }

  const discount = await AutomaticDiscount.create({
    name: String(name).trim(),
    discountType,
    discountValue: val,
    appliesTo,
    selectedProducts: Array.isArray(selectedProducts) ? selectedProducts : [],
    selectedCategories: Array.isArray(selectedCategories)
      ? selectedCategories
      : [],
    minimumPurchase: Math.max(0, Number(minimumPurchase || 0)),
    maximumDiscount:
      maximumDiscount !== null && maximumDiscount !== ""
        ? Math.max(0, Number(maximumDiscount))
        : null,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    priority,
    isActive: Boolean(isActive),
    applyToDiscountedProducts: Boolean(applyToDiscountedProducts),
    allowStacking: Boolean(allowStacking),
    conflictStrategy,
  });

  return res
    .status(201)
    .json(
      ApiResponse.created(
        {
          ...discount.toObject(),
          displayStatus: computeDisplayStatus(discount),
        },
        "Automatic discount created successfully",
      ),
    );
});

// PUT /api/automatic-discounts/admin/:id
export const updateAdminAutomaticDiscount = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid automatic discount ID");
  }

  const discount = await AutomaticDiscount.findById(id);
  if (!discount) {
    throw ApiError.notFound("Automatic discount not found");
  }

  const {
    name,
    discountType,
    discountValue,
    appliesTo,
    selectedProducts,
    selectedCategories,
    minimumPurchase,
    maximumDiscount,
    startDate,
    endDate,
    priority,
    isActive,
    applyToDiscountedProducts,
    allowStacking,
    conflictStrategy,
  } = req.body;

  if (name !== undefined) {
    if (!String(name).trim()) {
      throw ApiError.badRequest("Discount name is required");
    }
    discount.name = String(name).trim();
  }
  if (discountType !== undefined) discount.discountType = discountType;
  if (discountValue !== undefined) {
    const val = Number(discountValue);
    if (!Number.isFinite(val) || val <= 0) {
      throw ApiError.badRequest("Discount value must be greater than 0");
    }
    if (discount.discountType === "percentage" && val > 100) {
      throw ApiError.badRequest("Percentage discount cannot exceed 100%");
    }
    discount.discountValue = val;
  }
  if (appliesTo !== undefined) discount.appliesTo = appliesTo;
  if (selectedProducts !== undefined) {
    discount.selectedProducts = Array.isArray(selectedProducts)
      ? selectedProducts
      : [];
  }
  if (selectedCategories !== undefined) {
    discount.selectedCategories = Array.isArray(selectedCategories)
      ? selectedCategories
      : [];
  }
  if (minimumPurchase !== undefined) {
    discount.minimumPurchase = Math.max(0, Number(minimumPurchase || 0));
  }
  if (maximumDiscount !== undefined) {
    discount.maximumDiscount =
      maximumDiscount !== null && maximumDiscount !== ""
        ? Math.max(0, Number(maximumDiscount))
        : null;
  }
  if (startDate !== undefined) discount.startDate = new Date(startDate);
  if (endDate !== undefined) discount.endDate = new Date(endDate);
  if (discount.endDate < discount.startDate) {
    throw ApiError.badRequest("End date must be after start date");
  }
  if (priority !== undefined) discount.priority = priority;
  if (isActive !== undefined) discount.isActive = Boolean(isActive);
  if (applyToDiscountedProducts !== undefined) {
    discount.applyToDiscountedProducts = Boolean(applyToDiscountedProducts);
  }
  if (allowStacking !== undefined) {
    discount.allowStacking = Boolean(allowStacking);
  }
  if (conflictStrategy !== undefined) {
    discount.conflictStrategy = conflictStrategy;
  }

  await discount.save();

  return res.status(200).json(
    ApiResponse.success(
      {
        ...discount.toObject(),
        displayStatus: computeDisplayStatus(discount),
      },
      "Automatic discount updated successfully",
    ),
  );
});

// PATCH /api/automatic-discounts/admin/:id/toggle
export const toggleAdminAutomaticDiscountStatus = asyncHandler(
  async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw ApiError.badRequest("Invalid automatic discount ID");
    }
    const discount = await AutomaticDiscount.findById(id);
    if (!discount) {
      throw ApiError.notFound("Automatic discount not found");
    }
    discount.isActive = !discount.isActive;
    await discount.save();

    return res.status(200).json(
      ApiResponse.success(
        {
          ...discount.toObject(),
          displayStatus: computeDisplayStatus(discount),
        },
        `Automatic discount ${discount.isActive ? "activated" : "deactivated"}`,
      ),
    );
  },
);

// DELETE /api/automatic-discounts/admin/:id
export const deleteAdminAutomaticDiscount = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid automatic discount ID");
  }
  const discount = await AutomaticDiscount.findByIdAndDelete(id);
  if (!discount) {
    throw ApiError.notFound("Automatic discount not found");
  }
  return res
    .status(200)
    .json(ApiResponse.success(null, "Automatic discount deleted successfully"));
});
