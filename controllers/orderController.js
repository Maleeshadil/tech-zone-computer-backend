import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Order from "../models/order.js";
import Product from "../models/product.js";
import User from "../models/user.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { getNextSequence } from "../utils/sequenceHelper.js";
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

  const deliveryConfig =
    DELIVERY_CONFIG[deliveryMethodId] || DELIVERY_CONFIG.standard;

  const subtotal = sanitizedItems.reduce(
    (sum, item) => sum + item.price * item.qty,
    0,
  );
  const deliveryFee = subtotal > 0 ? deliveryConfig.price : 0;
  const total = subtotal + deliveryFee;

  const orderDate = new Date();
  const estimatedDeliveryStart = addWorkingDays(
    orderDate,
    deliveryConfig.minDays,
  );
  const estimatedDeliveryEnd = addWorkingDays(orderDate, deliveryConfig.maxDays);

  const seq = await getNextSequence("order");
  const orderNumber = `TZ-${orderDate.getFullYear()}-${String(seq).padStart(6, "0")}`;

  const user = await getOptionalUser(req);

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
    deliveryFee,
    total,
    status: "Order Confirmed",
    orderDate,
    estimatedDeliveryStart,
    estimatedDeliveryEnd,
    emailSent: false,
  });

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
    process.env.SYSTEM_EMAIL || process.env.MAIL_FROM || process.env.MAIL_USER || "",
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

