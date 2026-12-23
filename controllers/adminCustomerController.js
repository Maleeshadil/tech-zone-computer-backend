import mongoose from "mongoose";
import User from "../models/user.js";
import Order from "../models/order.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

const VALID_CUSTOMER_STATUSES = ["Active", "VIP", "Pending", "Suspended"];

const resolveCustomerStatus = (user, orderStats) => {
  if (user.isBlocked) return "Suspended";
  if (user.customerStatus && VALID_CUSTOMER_STATUSES.includes(user.customerStatus)) {
    return user.customerStatus;
  }
  if ((orderStats?.ordersCount || 0) >= 5 || (orderStats?.totalSpent || 0) >= 300000) {
    return "VIP";
  }
  return "Active";
};

// GET /api/admin/customers
export const getAdminCustomers = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 8,
    search = "",
    status = "all",
    joinDate = "all",
    all = "false",
  } = req.query;

  const [users, orders] = await Promise.all([
    User.find({ isAdmin: { $ne: true } })
      .select("-password -resetPasswordToken -resetPasswordExpire")
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
    Order.find({})
      .select("user shippingInfo.email shippingInfo.phone total status orderDate createdAt")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  // Build order stats map by userId and email
  const statsByUserId = new Map();
  const statsByEmail = new Map();

  for (const ord of orders) {
    const emailKey = String(ord.shippingInfo?.email || "").trim().toLowerCase();
    const userIdKey = ord.user ? String(ord.user) : "";
    const isCancelled = ord.status === "Cancelled";
    const amount = isCancelled ? 0 : Number(ord.total || 0);
    const phone = ord.shippingInfo?.phone || "";

    const updateEntry = (map, key) => {
      if (!key) return;
      const existing = map.get(key) || {
        ordersCount: 0,
        totalSpent: 0,
        phone: "",
        lastOrderDate: null,
      };
      existing.ordersCount += 1;
      existing.totalSpent += amount;
      if (!existing.phone && phone) existing.phone = phone;
      const dt = ord.orderDate || ord.createdAt;
      if (!existing.lastOrderDate && dt) existing.lastOrderDate = dt;
      map.set(key, existing);
    };

    updateEntry(statsByUserId, userIdKey);
    updateEntry(statsByEmail, emailKey);
  }

  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

  const enrichedCustomers = users.map((user) => {
    const idStr = String(user._id);
    const emailKey = String(user.email || "").trim().toLowerCase();
    const orderStats =
      statsByUserId.get(idStr) || statsByEmail.get(emailKey) || {
        ordersCount: 0,
        totalSpent: 0,
        phone: "",
        lastOrderDate: null,
      };

    const joinAt = user.createdAt || user._id.getTimestamp();
    const resolvedStatus = resolveCustomerStatus(user, orderStats);

    return {
      _id: idStr,
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      fullName: `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Customer",
      email: user.email,
      phone: user.phone || orderStats.phone || "-",
      image: user.image || "/images/default-profile.png",
      joinDate: joinAt,
      status: resolvedStatus,
      isBlocked: Boolean(user.isBlocked),
      isEmailVerified: Boolean(user.isEmailVerified),
      ordersCount: orderStats.ordersCount,
      totalSpent: orderStats.totalSpent,
      lastOrderDate: orderStats.lastOrderDate,
    };
  });

  const stats = {
    totalCustomers: enrichedCustomers.length,
    activeCustomers: enrichedCustomers.filter(
      (c) => c.status === "Active" || c.status === "VIP",
    ).length,
    newCustomers: enrichedCustomers.filter(
      (c) => new Date(c.joinDate).getTime() >= thirtyDaysAgo,
    ).length,
    inactiveCustomers: enrichedCustomers.filter(
      (c) => c.status === "Suspended" || c.status === "Pending",
    ).length,
  };

  // Apply filters
  const q = String(search || "").trim().toLowerCase();
  const filtered = enrichedCustomers.filter((c) => {
    if (status !== "all" && c.status !== status) {
      return false;
    }

    if (joinDate !== "all") {
      const joinedMs = new Date(c.joinDate).getTime();
      const daysMap = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };
      const days = daysMap[joinDate];
      if (days && joinedMs < now - days * 24 * 60 * 60 * 1000) {
        return false;
      }
    }

    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q) ||
      (c.phone || "").toLowerCase().includes(q)
    );
  });

  if (all === "true") {
    return res.status(200).json({
      success: true,
      message: "Customers fetched successfully",
      data: filtered,
      stats,
    });
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 8));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const start = (safePage - 1) * limitNum;
  const paginated = filtered.slice(start, start + limitNum);

  return res.status(200).json({
    success: true,
    message: "Customers fetched successfully",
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

// PATCH /api/admin/customers/:id
export const updateAdminCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid customer ID");
  }

  const { firstName, lastName, phone, status } = req.body;
  const update = {};

  if (firstName !== undefined && String(firstName).trim()) {
    update.firstName = String(firstName).trim();
  }
  if (lastName !== undefined && String(lastName).trim()) {
    update.lastName = String(lastName).trim();
  }
  if (phone !== undefined) {
    update.phone = String(phone).trim();
  }
  if (status !== undefined) {
    if (!VALID_CUSTOMER_STATUSES.includes(status)) {
      throw ApiError.badRequest("Invalid customer status");
    }
    update.customerStatus = status;
    update.isBlocked = status === "Suspended";
  }

  const updated = await User.findOneAndUpdate(
    { _id: id, isAdmin: { $ne: true } },
    { $set: update },
    { returnDocument: "after" },
  ).select("-password -resetPasswordToken -resetPasswordExpire");

  if (!updated) {
    throw ApiError.notFound("Customer not found");
  }

  return res
    .status(200)
    .json(ApiResponse.success(updated, "Customer updated successfully"));
});

// DELETE /api/admin/customers/:id
export const deleteAdminCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid customer ID");
  }

  const deleted = await User.findOneAndDelete({
    _id: id,
    isAdmin: { $ne: true },
  });

  if (!deleted) {
    throw ApiError.notFound("Customer not found");
  }

  return res
    .status(200)
    .json(ApiResponse.success({}, "Customer deleted successfully"));
});
