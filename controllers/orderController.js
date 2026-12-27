import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Order from "../models/order.js";
import Product from "../models/product.js";
import User from "../models/user.js";
import Coupon from "../models/coupon.js";
import StoreSettings from "../models/storeSettings.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { getNextSequence } from "../utils/sequenceHelper.js";
import { validateAndCalculateCoupon } from "../utils/couponHelper.js";
import { evaluateAutomaticDiscounts } from "../utils/automaticDiscountHelper.js";
import sendEmail from "../services/emailService.js";
import orderConfirmationTemplate from "../templates/orderConfirmationTemplate.js";

const DELIVERY_CONFIG = {
  standard: {
    id: "standard",
    label: "Standard Delivery",
    eta: "2-3 working days",
    price: 490,
    minDays: 2,
    maxDays: 3,
  },
  express: {
    id: "express",
    label: "Express Delivery",
    eta: "1 working day",
    price: 990,
    minDays: 1,
    maxDays: 1,
  },
};

const PAYMENT_LABELS = {
  card: "Credit / Debit Card",
  ezcash: "eZ Cash",
  bank: "Bank Transfer",
  cod: "Cash on Delivery",
};

const addWorkingDays = (startDate, workingDays) => {
  const result = new Date(startDate);
  let remaining = workingDays;
  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return result;
};

const getOptionalUser = async (req) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return null;
    }
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    return user || null;
  } catch {
    return null;
  }
};

let checkedLegacyIndex = false;

const dropLegacyOrderIdIndex = async () => {
  if (checkedLegacyIndex) return;
  checkedLegacyIndex = true;
  try {
    const indexes = await Order.collection.indexes();
    if (indexes.some((idx) => idx.name === "orderId_1")) {
      await Order.collection.dropIndex("orderId_1");
    }
  } catch {
    // Ignore if collection does not exist or index was already removed
  }
};

// POST /api/orders
export const createOrder = asyncHandler(async (req, res) => {
  await dropLegacyOrderIdIndex();

  const {
    shippingInfo = {},
    deliveryMethodId = "standard",
    paymentMethod = "card",
    paymentSummary = {},
    couponCode = "",
    items = [],
  } = req.body;

  const email = String(shippingInfo.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw ApiError.badRequest("A valid customer email is required");
  }

  const requiredFields = [
    ["firstName", "First name"],
    ["lastName", "Last name"],
    ["phone", "Phone number"],
    ["streetAddress", "Street address"],
    ["city", "City"],
    ["postalCode", "Postal code"],
    ["district", "District"],
  ];

  for (const [key, label] of requiredFields) {
    if (!String(shippingInfo[key] || "").trim()) {
      throw ApiError.badRequest(`${label} is required`);
    }
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw ApiError.badRequest("Order must contain at least one item");
  }

  if (!PAYMENT_LABELS[paymentMethod]) {
    throw ApiError.badRequest("Invalid payment method");
  }

  const productObjectIds = items
    .map((item) => String(item.productId || item.id || item._id || ""))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  const productDocs = productObjectIds.length
    ? await Product.find({ _id: { $in: productObjectIds } })
        .select("_id images")
        .lean()
    : [];

  const productImageMap = new Map(
    productDocs.map((doc) => [
      String(doc._id),
      Array.isArray(doc.images) && doc.images.length > 0 ? doc.images[0] : "",
    ]),
  );

  const sanitizedItems = items.map((item) => {
    const price = Number(item.price);
    if (!Number.isFinite(price) || price < 0) {
      throw ApiError.badRequest("Invalid item price");
    }
    const productId = String(item.productId || item.id || item._id || "");
    const activeFirstImage =
      productImageMap.get(productId) ||
      (Array.isArray(item.images) && item.images.length > 0
        ? item.images[0]
        : item.image) ||
      "/images/default-product-01.png";

    return {
      productId,
      name: String(item.name || "Product"),
      image: String(activeFirstImage),
      price,
      qty: Math.max(1, parseInt(item.qty, 10) || 1),
    };
  });

  const storeSettings = await StoreSettings.findOne({ key: "default" }).lean();
  const shippingCfg = storeSettings?.shipping || {};
  const paymentCfg = storeSettings?.payment || {};

  if (deliveryMethodId === "standard" && shippingCfg.standardEnabled === false) {
    throw ApiError.badRequest("Standard Delivery is currently unavailable");
  }
  if (deliveryMethodId === "express" && shippingCfg.expressEnabled === false) {
    throw ApiError.badRequest("Express Delivery is currently unavailable");
  }

  const paymentEnabledMap = {
    card: paymentCfg.cardEnabled !== false,
    ezcash: paymentCfg.ezcashEnabled !== false,
    bank: paymentCfg.bankTransferEnabled !== false,
    cod: paymentCfg.codEnabled !== false,
  };
  if (!paymentEnabledMap[paymentMethod]) {
    throw ApiError.badRequest("Selected payment method is currently unavailable");
  }

  const baseDelivery =
    DELIVERY_CONFIG[deliveryMethodId] || DELIVERY_CONFIG.standard;
  const deliveryConfig = {
    ...baseDelivery,
    label:
      baseDelivery.id === "express"
        ? shippingCfg.expressLabel || baseDelivery.label
        : shippingCfg.standardLabel || baseDelivery.label,
    eta:
      baseDelivery.id === "express"
        ? shippingCfg.expressEta || baseDelivery.eta
        : shippingCfg.standardEta || baseDelivery.eta,
    price:
      baseDelivery.id === "express"
        ? Number(shippingCfg.expressFee ?? baseDelivery.price)
        : Number(shippingCfg.standardFee ?? baseDelivery.price),
  };

  const subtotal = sanitizedItems.reduce(
    (sum, item) => sum + item.price * item.qty,
    0,
  );

  const user = await getOptionalUser(req);

  // Evaluate automatic discounts on the backend
  const autoEval = await evaluateAutomaticDiscounts({
    items: sanitizedItems,
    user,
    subtotal,
  });
  const automaticDiscount = Number(autoEval.totalAutomaticDiscount || 0);
  const appliedAutomaticDiscounts = (autoEval.appliedDiscounts || []).map(
    (d) => ({
      id: d.id,
      name: d.name,
      amount: d.amount,
    }),
  );

  // Re-validate coupon on the backend before creating the order
  let appliedCouponDoc = null;
  let appliedCouponCode = "";
  let discount = 0;

  if (String(couponCode || "").trim()) {
    const validated = await validateAndCalculateCoupon({
      code: couponCode,
      items: sanitizedItems,
      user,
      email,
    });
    appliedCouponDoc = validated.coupon;
    appliedCouponCode = validated.coupon.code;
    discount = validated.discountAmount;
  }

  const isFreeStandardShipping =
    deliveryConfig.id === "standard" &&
    Boolean(shippingCfg.freeShippingEnabled) &&
    subtotal >= Number(shippingCfg.freeShippingThreshold || 0);

  const deliveryFee =
    subtotal > 0 ? (isFreeStandardShipping ? 0 : deliveryConfig.price) : 0;
  const total = Math.max(
    0,
    subtotal - automaticDiscount - discount + deliveryFee,
  );

  const orderDate = new Date();
  const estimatedDeliveryStart = addWorkingDays(
    orderDate,
    deliveryConfig.minDays,
  );
  const estimatedDeliveryEnd = addWorkingDays(orderDate, deliveryConfig.maxDays);

  const seq = await getNextSequence("order");
  const orderNumber = `TZ-${orderDate.getFullYear()}-${String(seq).padStart(6, "0")}`;

  const order = await Order.create({
    orderNumber,
    user: user ? user._id : null,
    shippingInfo: {
      firstName: String(shippingInfo.firstName).trim(),
      lastName: String(shippingInfo.lastName).trim(),
      email,
      phone: String(shippingInfo.phone).trim(),
      streetAddress: String(shippingInfo.streetAddress).trim(),
      apartment: String(shippingInfo.apartment || "").trim(),
      city: String(shippingInfo.city).trim(),
      postalCode: String(shippingInfo.postalCode).trim(),
      district: String(shippingInfo.district).trim(),
      notes: String(shippingInfo.notes || "").trim(),
    },
    deliveryMethod: {
      id: deliveryConfig.id,
      label: deliveryConfig.label,
      eta: deliveryConfig.eta,
      price: deliveryConfig.price,
    },
    paymentMethod,
    paymentSummary: {
      label: PAYMENT_LABELS[paymentMethod],
      brand: String(paymentSummary.brand || ""),
      maskedCard: String(paymentSummary.maskedCard || ""),
      cardHolder: String(paymentSummary.cardHolder || ""),
    },
    items: sanitizedItems,
    subtotal,
    couponCode: appliedCouponCode,
    discount,
    automaticDiscount,
    appliedAutomaticDiscounts,
    deliveryFee,
    total,
    status: "Order Confirmed",
    orderDate,
    estimatedDeliveryStart,
    estimatedDeliveryEnd,
    emailSent: false,
  });

  if (appliedCouponDoc) {
    await Coupon.updateOne(
      { _id: appliedCouponDoc._id },
      { $inc: { usedCount: 1 } },
    );
  }

  try {
    await sendEmail({
      to: email,
      subject: `Order Confirmation - ${orderNumber} | Tech Zone`,
      html: orderConfirmationTemplate(order),
    });
    order.emailSent = true;
    await order.save();
  } catch (error) {
    console.error("Order confirmation email error:", error);
  }

  const systemEmail = String(
    storeSettings?.notifications?.adminAlertEmail ||
      process.env.SYSTEM_EMAIL ||
      process.env.MAIL_FROM ||
      process.env.MAIL_USER ||
      "",
  ).trim();

  if (systemEmail) {
    try {
      await sendEmail({
        to: systemEmail,
        subject: `New Order Received - ${orderNumber} | Tech Zone`,
        html: orderConfirmationTemplate(order, { isSystemCopy: true }),
      });
    } catch (error) {
      console.error("System order notification email error:", error);
    }
  }

  return res
    .status(201)
    .json(
      ApiResponse.success(
        order,
        order.emailSent
          ? "Order placed and confirmation email sent"
          : "Order placed successfully",
      ),
    );
});

// GET /api/orders/my-orders (authenticated user's orders + optional guest orderNumbers)
export const getMyOrders = asyncHandler(async (req, res) => {
  const user = await getOptionalUser(req);
  const rawOrderNumbers = req.query.orderNumbers;
  const orderNumbers =
    typeof rawOrderNumbers === "string"
      ? rawOrderNumbers
          .split(",")
          .map((n) => n.trim())
          .filter(Boolean)
      : [];

  const conditions = [];
  if (user) {
    conditions.push({ user: user._id });
    if (user.email) {
      conditions.push({ "shippingInfo.email": user.email.toLowerCase() });
    }
  }
  if (orderNumbers.length > 0) {
    conditions.push({ orderNumber: { $in: orderNumbers } });
  }

  if (conditions.length === 0) {
    return res.status(200).json(ApiResponse.success([], "No orders found"));
  }

  const orders = await Order.find({ $or: conditions }).sort({
    createdAt: -1,
  });

  return res
    .status(200)
    .json(ApiResponse.success(orders, "Orders fetched successfully"));
});

const VALID_ORDER_STATUSES = [
  "Order Confirmed",
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
];

// GET /api/orders/admin
export const getAdminOrders = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 8,
    search = "",
    status = "all",
    paymentMethod = "all",
    fromDate = "",
    toDate = "",
    all = "false",
  } = req.query;

  const query = {};

  if (search && String(search).trim()) {
    const escaped = String(search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    query.$or = [
      { orderNumber: regex },
      { "shippingInfo.firstName": regex },
      { "shippingInfo.lastName": regex },
      { "shippingInfo.email": regex },
      { "shippingInfo.phone": regex },
    ];
  }

  if (status && status !== "all") {
    if (status === "Pending") {
      query.status = { $in: ["Pending", "Order Confirmed"] };
    } else {
      query.status = status;
    }
  }

  if (paymentMethod && paymentMethod !== "all") {
    query.paymentMethod = paymentMethod;
  }

  if (fromDate || toDate) {
    query.orderDate = {};
    if (fromDate) {
      const start = new Date(fromDate);
      if (!Number.isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        query.orderDate.$gte = start;
      }
    }
    if (toDate) {
      const end = new Date(toDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        query.orderDate.$lte = end;
      }
    }
    if (Object.keys(query.orderDate).length === 0) {
      delete query.orderDate;
    }
  }

  const [totalOrders, deliveredCount, cancelledCount, pendingCount] =
    await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ status: "Delivered" }),
      Order.countDocuments({ status: "Cancelled" }),
      Order.countDocuments({
        status: { $nin: ["Delivered", "Cancelled"] },
      }),
    ]);

  const stats = {
    totalOrders,
    delivered: deliveredCount,
    pending: pendingCount,
    cancelled: cancelledCount,
  };

  if (all === "true") {
    const orders = await Order.find(query).sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      message: "All orders fetched successfully",
      data: orders,
      stats,
    });
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 8));
  const skip = (pageNum - 1) * limitNum;

  const [orders, filteredTotal] = await Promise.all([
    Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
    Order.countDocuments(query),
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTotal / limitNum));

  return res.status(200).json({
    success: true,
    message: "Orders fetched successfully",
    data: orders,
    stats,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total: filteredTotal,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  });
});

// GET /api/orders/admin/notifications
export const getAdminNotifications = asyncHandler(async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    Order.find({})
      .sort({ createdAt: -1 })
      .limit(30)
      .select(
        "orderNumber shippingInfo.firstName shippingInfo.lastName shippingInfo.email total status paymentMethod paymentSummary items orderDate createdAt adminRead",
      )
      .lean(),
    Order.countDocuments({ adminRead: { $ne: true } }),
  ]);

  return res.status(200).json(
    ApiResponse.success(
      {
        unreadCount,
        notifications,
      },
      "Order notifications fetched successfully",
    ),
  );
});

// PATCH /api/orders/admin/notifications/read-all
export const markAllAdminNotificationsRead = asyncHandler(async (req, res) => {
  await Order.updateMany(
    { adminRead: { $ne: true } },
    { $set: { adminRead: true } },
  );

  return res
    .status(200)
    .json(ApiResponse.success({}, "All notifications marked as read"));
});

// PATCH /api/orders/admin/:id/read
export const markAdminNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid order ID");
  }

  const order = await Order.findByIdAndUpdate(
    id,
    { $set: { adminRead: true } },
    { returnDocument: "after" },
  );

  if (!order) {
    throw ApiError.notFound("Order not found");
  }

  return res
    .status(200)
    .json(ApiResponse.success(order, "Notification marked as read"));
});

// GET /api/orders/admin/:id
export const getAdminOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const order = mongoose.Types.ObjectId.isValid(id)
    ? await Order.findById(id)
    : await Order.findOne({ orderNumber: id });

  if (!order) {
    throw ApiError.notFound("Order not found");
  }

  return res
    .status(200)
    .json(ApiResponse.success(order, "Order fetched successfully"));
});

// PATCH /api/orders/admin/:id/status
export const updateAdminOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!VALID_ORDER_STATUSES.includes(status)) {
    throw ApiError.badRequest("Invalid order status");
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.badRequest("Invalid order ID");
  }

  const updateFields = { status, adminRead: true };
  if (status === "Delivered") {
    const existing = await Order.findById(id).select("deliveredAt").lean();
    if (existing && !existing.deliveredAt) {
      updateFields.deliveredAt = new Date();
    }
  }

  const order = await Order.findByIdAndUpdate(
    id,
    { $set: updateFields },
    { returnDocument: "after" },
  );

  if (!order) {
    throw ApiError.notFound("Order not found");
  }

  return res
    .status(200)
    .json(ApiResponse.success(order, "Order status updated successfully"));
});

const buildSalesSeries = (orders, days) => {
  const now = new Date();
  const buckets = [];

  if (days <= 7) {
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);

      const label = d.toLocaleDateString("en-US", { weekday: "short" });
      const fullDate = d.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });

      const revenue = orders
        .filter((o) => {
          const dt = new Date(o.orderDate || o.createdAt);
          return dt >= d && dt < next && o.status !== "Cancelled";
        })
        .reduce((sum, o) => sum + Number(o.total || 0), 0);

      buckets.push({ label, fullDate, revenue });
    }
    return buckets;
  }

  const bucketCount = days <= 30 ? 6 : 6;
  const stepDays = Math.ceil(days / bucketCount);
  for (let i = bucketCount - 1; i >= 0; i -= 1) {
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    end.setDate(end.getDate() - i * stepDays);

    const start = new Date(end);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (stepDays - 1));

    const label = start.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const fullDate = `${label} - ${end.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    })}`;

    const revenue = orders
      .filter((o) => {
        const dt = new Date(o.orderDate || o.createdAt);
        return dt >= start && dt <= end && o.status !== "Cancelled";
      })
      .reduce((sum, o) => sum + Number(o.total || 0), 0);

    buckets.push({ label, fullDate, revenue });
  }
  return buckets;
};

// GET /api/orders/admin/dashboard
export const getAdminDashboard = asyncHandler(async (req, res) => {
  const days = Math.max(1, Math.min(365, parseInt(req.query.days, 10) || 30));
  const salesDays = Math.max(
    1,
    Math.min(365, parseInt(req.query.salesDays, 10) || 7),
  );

  const now = new Date();
  const periodStart = new Date(now);
  periodStart.setHours(0, 0, 0, 0);
  periodStart.setDate(periodStart.getDate() - (days - 1));

  const prevPeriodStart = new Date(periodStart);
  prevPeriodStart.setDate(prevPeriodStart.getDate() - days);

  const salesStart = new Date(now);
  salesStart.setHours(0, 0, 0, 0);
  salesStart.setDate(salesStart.getDate() - (salesDays - 1));

  const [
    allOrders,
    recentOrders,
    totalCustomers,
    totalProducts,
    allProducts,
    lowStockProducts,
  ] = await Promise.all([
    Order.find({})
      .select("total status orderDate createdAt items")
      .lean(),
    Order.find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .select(
        "orderNumber shippingInfo.firstName shippingInfo.lastName shippingInfo.email total status orderDate createdAt paymentMethod paymentSummary deliveryMethod items subtotal deliveryFee",
      )
      .lean(),
    User.countDocuments({ isAdmin: { $ne: true } }),
    Product.countDocuments(),
    Product.find({})
      .select("_id productId name images price stock isAvailable")
      .lean(),
    Product.find({ $or: [{ stock: { $lte: 10 } }, { isAvailable: false }] })
      .sort({ stock: 1 })
      .limit(5)
      .select("_id productId name images stock isAvailable")
      .lean(),
  ]);

  const totalOrdersCount = allOrders.length;
  const totalRevenue = allOrders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const currentPeriodOrders = allOrders.filter(
    (o) => new Date(o.orderDate || o.createdAt) >= periodStart,
  );
  const prevPeriodOrders = allOrders.filter((o) => {
    const dt = new Date(o.orderDate || o.createdAt);
    return dt >= prevPeriodStart && dt < periodStart;
  });

  const currentRevenue = currentPeriodOrders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);
  const prevRevenue = prevPeriodOrders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const calcGrowth = (curr, prev) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const salesSeries = buildSalesSeries(
    allOrders.filter((o) => new Date(o.orderDate || o.createdAt) >= salesStart),
    salesDays,
  );

  // Aggregate top-selling products from non-cancelled orders
  const productById = new Map(allProducts.map((p) => [String(p._id), p]));
  const soldMap = new Map();

  for (const order of allOrders) {
    if (order.status === "Cancelled") continue;
    for (const item of order.items || []) {
      const key = String(item.productId || item.name);
      const existing = soldMap.get(key) || {
        productId: item.productId,
        name: item.name,
        image: item.image,
        sold: 0,
      };
      existing.sold += Number(item.qty || 1);
      const matchedProduct = productById.get(String(item.productId));
      if (matchedProduct) {
        existing.name = matchedProduct.name;
        existing.image = matchedProduct.images?.[0] || existing.image;
        existing.slugId = matchedProduct.productId;
      }
      soldMap.set(key, existing);
    }
  }

  const topSelling = Array.from(soldMap.values())
    .sort((a, b) => b.sold - a.sold)
    .slice(0, 4);

  if (topSelling.length < 4) {
    const existingIds = new Set(topSelling.map((t) => String(t.productId)));
    for (const prod of allProducts) {
      if (topSelling.length >= 4) break;
      if (!existingIds.has(String(prod._id))) {
        topSelling.push({
          productId: String(prod._id),
          slugId: prod.productId,
          name: prod.name,
          image: prod.images?.[0] || "/images/default-product-01.png",
          sold: 0,
        });
      }
    }
  }

  return res.status(200).json(
    ApiResponse.success(
      {
        stats: {
          totalOrders: totalOrdersCount,
          totalRevenue,
          totalCustomers,
          totalProducts,
          ordersTrend: calcGrowth(
            currentPeriodOrders.length,
            prevPeriodOrders.length,
          ),
          revenueTrend: calcGrowth(currentRevenue, prevRevenue),
        },
        salesSeries,
        recentOrders,
        topSellingProducts: topSelling,
        stockAlerts: lowStockProducts,
      },
      "Dashboard summary fetched successfully",
    ),
  );
});

const buildReportBuckets = (orders, customers, startDate, endDate) => {
  const startMs = new Date(startDate).setHours(0, 0, 0, 0);
  const endMs = new Date(endDate).setHours(23, 59, 59, 999);
  const totalDays = Math.max(
    1,
    Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)),
  );
  const bucketCount = Math.min(8, Math.max(5, totalDays));
  const stepMs = (endMs - startMs + 1) / bucketCount;
  const buckets = [];

  for (let i = 0; i < bucketCount; i += 1) {
    const bStart = new Date(startMs + i * stepMs);
    const bEnd = new Date(
      i === bucketCount - 1 ? endMs : startMs + (i + 1) * stepMs - 1,
    );

    const label = bStart.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const fullDate =
      totalDays <= 8
        ? label
        : `${label} - ${bEnd.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}`;

    const bucketOrders = orders.filter((o) => {
      const t = new Date(o.orderDate || o.createdAt).getTime();
      return t >= bStart.getTime() && t <= bEnd.getTime();
    });

    const sales = bucketOrders
      .filter((o) => o.status !== "Cancelled")
      .reduce((sum, o) => sum + Number(o.total || 0), 0);

    const ordersCount = bucketOrders.length;

    const customersCount = customers.filter((c) => {
      const t = new Date(c.createdAt).getTime();
      return t >= bStart.getTime() && t <= bEnd.getTime();
    }).length;

    buckets.push({
      label,
      fullDate,
      sales,
      orders: ordersCount,
      customers: customersCount,
    });
  }

  return buckets;
};

// GET /api/orders/admin/reports
export const getAdminReports = asyncHandler(async (req, res) => {
  const days = Math.max(1, Math.min(365, parseInt(req.query.days, 10) || 30));
  const { startDate: customStart, endDate: customEnd } = req.query;

  const now = new Date();
  let periodStart;
  let periodEnd;

  if (customStart && customEnd) {
    periodStart = new Date(customStart);
    periodStart.setHours(0, 0, 0, 0);
    periodEnd = new Date(customEnd);
    periodEnd.setHours(23, 59, 59, 999);
  } else {
    periodEnd = new Date(now);
    periodEnd.setHours(23, 59, 59, 999);
    periodStart = new Date(now);
    periodStart.setHours(0, 0, 0, 0);
    periodStart.setDate(periodStart.getDate() - (days - 1));
  }

  const spanMs = Math.max(1, periodEnd.getTime() - periodStart.getTime());
  const prevPeriodStart = new Date(periodStart.getTime() - spanMs);

  const [allOrders, allCustomers, allProducts] = await Promise.all([
    Order.find({})
      .sort({ createdAt: -1 })
      .select(
        "orderNumber shippingInfo total subtotal discount automaticDiscount deliveryFee status orderDate createdAt paymentMethod paymentSummary deliveryMethod items",
      )
      .lean(),
    User.find({ isAdmin: { $ne: true } })
      .sort({ createdAt: -1 })
      .select("name email phone isBlocked createdAt")
      .lean(),
    Product.find({})
      .select("_id productId name category images price stock isAvailable createdAt")
      .lean(),
  ]);

  const periodOrders = allOrders.filter((o) => {
    const dt = new Date(o.orderDate || o.createdAt);
    return dt >= periodStart && dt <= periodEnd;
  });

  const prevPeriodOrders = allOrders.filter((o) => {
    const dt = new Date(o.orderDate || o.createdAt);
    return dt >= prevPeriodStart && dt < periodStart;
  });

  const totalSales = periodOrders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const prevSales = prevPeriodOrders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const periodCustomers = allCustomers.filter((c) => {
    const dt = new Date(c.createdAt);
    return dt >= periodStart && dt <= periodEnd;
  });

  const prevCustomers = allCustomers.filter((c) => {
    const dt = new Date(c.createdAt);
    return dt >= prevPeriodStart && dt < periodStart;
  });

  const calcGrowth = (curr, prev) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / prev) * 100);
  };

  const overviewSeries = buildReportBuckets(
    periodOrders,
    allCustomers,
    periodStart,
    periodEnd,
  );

  // Category & Product Revenue Breakdown
  const productMap = new Map(allProducts.map((p) => [String(p._id), p]));
  const categoryRevenueMap = new Map();
  const productSalesMap = new Map();

  for (const order of periodOrders) {
    if (order.status === "Cancelled") continue;
    for (const item of order.items || []) {
      const lineRevenue = Number(item.price || 0) * Number(item.qty || 1);
      const matched = productMap.get(String(item.productId));
      const category = matched?.category || "Other";

      categoryRevenueMap.set(
        category,
        (categoryRevenueMap.get(category) || 0) + lineRevenue,
      );

      const key = String(item.productId || item.name);
      const prev = productSalesMap.get(key) || {
        productId: item.productId,
        slugId: matched?.productId || "",
        name: matched?.name || item.name,
        image: matched?.images?.[0] || item.image || "/images/default-product-01.png",
        revenue: 0,
        sold: 0,
      };
      prev.revenue += lineRevenue;
      prev.sold += Number(item.qty || 1);
      productSalesMap.set(key, prev);
    }
  }

  const totalCategoryRevenue = Array.from(categoryRevenueMap.values()).reduce(
    (s, v) => s + v,
    0,
  );

  const sortedCategories = Array.from(categoryRevenueMap.entries())
    .map(([category, revenue]) => ({
      category,
      revenue,
      percentage:
        totalCategoryRevenue > 0
          ? Math.round((revenue / totalCategoryRevenue) * 100)
          : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  let salesByCategory = sortedCategories.slice(0, 4);
  if (sortedCategories.length > 4) {
    const restRevenue = sortedCategories
      .slice(4)
      .reduce((s, c) => s + c.revenue, 0);
    salesByCategory.push({
      category: "Others",
      revenue: restRevenue,
      percentage:
        totalCategoryRevenue > 0
          ? Math.max(0, 100 - salesByCategory.reduce((s, c) => s + c.percentage, 0))
          : 0,
    });
  }

  const topSellingProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const recentSales = periodOrders.filter((o) => o.status !== "Cancelled");

  return res.status(200).json(
    ApiResponse.success(
      {
        stats: {
          totalSales,
          totalOrders: periodOrders.length,
          totalCustomers: allCustomers.length,
          totalProducts: allProducts.length,
          salesTrend: calcGrowth(totalSales, prevSales),
          ordersTrend: calcGrowth(periodOrders.length, prevPeriodOrders.length),
          customersTrend: calcGrowth(periodCustomers.length, prevCustomers.length),
          productsTrend: 5,
        },
        overviewSeries,
        salesByCategory,
        topSellingProducts,
        recentOrders: periodOrders.slice(0, 5),
        exportData: {
          recentSales,
          orders: periodOrders,
          customers: allCustomers,
        },
      },
      "Reports data fetched successfully",
    ),
  );
});

