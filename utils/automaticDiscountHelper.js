import mongoose from "mongoose";
import AutomaticDiscount from "../models/automaticDiscount.js";
import Product from "../models/product.js";

const PRIORITY_RANK = {
  High: 4,
  Medium: 3,
  Normal: 2,
  Low: 1,
};

const isWithinActiveDateRange = (discount, now = new Date()) => {
  if (!discount.isActive) return false;
  const start = new Date(discount.startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(discount.endDate);
  end.setHours(23, 59, 59, 999);
  return now >= start && now <= end;
};

const computeDiscountAmount = (discount, baseAmount) => {
  if (baseAmount <= 0) return 0;
  let amount = 0;
  if (discount.discountType === "percentage") {
    amount = (baseAmount * Number(discount.discountValue || 0)) / 100;
  } else {
    amount = Number(discount.discountValue || 0);
  }
  if (
    discount.maximumDiscount !== null &&
    discount.maximumDiscount !== undefined &&
    Number(discount.maximumDiscount) > 0
  ) {
    amount = Math.min(amount, Number(discount.maximumDiscount));
  }
  return Math.max(0, Math.min(baseAmount, Math.round(amount)));
};

/**
 * Evaluates all active automatic discounts against cart items & optional user.
 * Enforces:
 * 1. Active date range
 * 2. Already-discounted product rule (applyToDiscountedProducts)
 * 3. Multiple automatic discounts stacking rule (allowStacking)
 * 4. Conflict resolution (highest_discount vs priority)
 */
export const evaluateAutomaticDiscounts = async ({
  items = [],
  user = null,
  subtotal: providedSubtotal = null,
}) => {
  if (!Array.isArray(items) || items.length === 0) {
    return { totalAutomaticDiscount: 0, appliedDiscounts: [] };
  }

  const now = new Date();
  const allRules = await AutomaticDiscount.find({ isActive: true }).lean();
  const activeRules = allRules.filter((rule) =>
    isWithinActiveDateRange(rule, now),
  );

  if (activeRules.length === 0) {
    return { totalAutomaticDiscount: 0, appliedDiscounts: [] };
  }

  // Load product metadata so we know category and whether product is already discounted
  const productIds = items
    .map((i) => String(i.productId || i.id || i._id || ""))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  const productDocs = productIds.length
    ? await Product.find({ _id: { $in: productIds } })
        .select("_id category price labelledPrice")
        .lean()
    : [];

  const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

  const normalizedItems = items.map((item) => {
    const pid = String(item.productId || item.id || item._id || "");
    const doc = productMap.get(pid);
    const qty = Math.max(1, Number(item.quantity || item.qty || 1));
    const unitPrice = Number(item.price || doc?.price || 0);
    const lineTotal = unitPrice * qty;
    const isAlreadyDiscounted = Boolean(
      doc && Number(doc.labelledPrice || 0) > Number(doc.price || 0),
    );
    return {
      pid,
      category: doc?.category || item.category || "",
      lineTotal,
      isAlreadyDiscounted,
    };
  });

  const cartSubtotal =
    providedSubtotal !== null
      ? Number(providedSubtotal)
      : normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0);

  // Calculate candidate discounts that meet minimumPurchase and eligibility
  const candidates = [];

  for (const rule of activeRules) {
    if (cartSubtotal < Number(rule.minimumPurchase || 0)) {
      continue;
    }

    if (rule.appliesTo === "customers" && !user) {
      continue;
    }

    let eligibleBase = 0;

    if (rule.appliesTo === "orders" || rule.appliesTo === "customers") {
      const eligibleItems = normalizedItems.filter(
        (item) => !item.isAlreadyDiscounted || rule.applyToDiscountedProducts,
      );
      eligibleBase = eligibleItems.reduce((s, i) => s + i.lineTotal, 0);
    } else if (rule.appliesTo === "categories") {
      const selectedCats = (rule.selectedCategories || []).map((c) =>
        c.toLowerCase(),
      );
      const eligibleItems = normalizedItems.filter((item) => {
        if (item.isAlreadyDiscounted && !rule.applyToDiscountedProducts) {
          return false;
        }
        if (selectedCats.length === 0) return true;
        return selectedCats.includes((item.category || "").toLowerCase());
      });
      eligibleBase = eligibleItems.reduce((s, i) => s + i.lineTotal, 0);
    } else {
      // appliesTo === "products"
      const selectedProds = rule.selectedProducts || [];
      const eligibleItems = normalizedItems.filter((item) => {
        if (item.isAlreadyDiscounted && !rule.applyToDiscountedProducts) {
          return false;
        }
        if (selectedProds.length === 0) return true;
        return selectedProds.includes(item.pid);
      });
      eligibleBase = eligibleItems.reduce((s, i) => s + i.lineTotal, 0);
    }

    if (eligibleBase <= 0) continue;

    const amount = computeDiscountAmount(rule, eligibleBase);
    if (amount <= 0) continue;

    candidates.push({
      id: String(rule._id),
      name: rule.name,
      discountType: rule.discountType,
      discountValue: rule.discountValue,
      priority: rule.priority || "Normal",
      priorityRank: PRIORITY_RANK[rule.priority] || 2,
      allowStacking: Boolean(rule.allowStacking),
      conflictStrategy: rule.conflictStrategy || "highest_discount",
      amount,
    });
  }

  if (candidates.length === 0) {
    return { totalAutomaticDiscount: 0, appliedDiscounts: [] };
  }

  // Separate stackable vs exclusive candidates
  const stackable = candidates.filter((c) => c.allowStacking);
  const exclusive = candidates.filter((c) => !c.allowStacking);

  const usePriority = candidates.some((c) => c.conflictStrategy === "priority");

  const sortCandidates = (list) =>
    [...list].sort((a, b) => {
      if (usePriority && b.priorityRank !== a.priorityRank) {
        return b.priorityRank - a.priorityRank;
      }
      if (b.amount !== a.amount) {
        return b.amount - a.amount;
      }
      return b.priorityRank - a.priorityRank;
    });

  // Compute total if using stackable rules
  let stackTotal = 0;
  const stackedList = [];
  for (const rule of sortCandidates(stackable)) {
    const remaining = Math.max(0, cartSubtotal - stackTotal);
    const applied = Math.min(rule.amount, remaining);
    if (applied > 0) {
      stackTotal += applied;
      stackedList.push({ ...rule, amount: applied });
    }
  }

  // Best single exclusive rule
  const bestExclusive = sortCandidates(exclusive)[0] || null;

  if (!bestExclusive) {
    return {
      totalAutomaticDiscount: Math.min(cartSubtotal, stackTotal),
      appliedDiscounts: stackedList.map(({ id, name, discountType, discountValue, amount, priority }) => ({
        id,
        name,
        discountType,
        discountValue,
        amount,
        priority,
      })),
    };
  }

  if (stackedList.length === 0) {
    return {
      totalAutomaticDiscount: Math.min(cartSubtotal, bestExclusive.amount),
      appliedDiscounts: [
        {
          id: bestExclusive.id,
          name: bestExclusive.name,
          discountType: bestExclusive.discountType,
          discountValue: bestExclusive.discountValue,
          amount: bestExclusive.amount,
          priority: bestExclusive.priority,
        },
      ],
    };
  }

  // Compare best exclusive vs combined stackable using configured conflictStrategy
  const bestStackRank = Math.max(...stackedList.map((s) => s.priorityRank));
  const chooseExclusive = usePriority
    ? bestExclusive.priorityRank > bestStackRank ||
      (bestExclusive.priorityRank === bestStackRank &&
        bestExclusive.amount >= stackTotal)
    : bestExclusive.amount >= stackTotal;

  if (chooseExclusive) {
    return {
      totalAutomaticDiscount: Math.min(cartSubtotal, bestExclusive.amount),
      appliedDiscounts: [
        {
          id: bestExclusive.id,
          name: bestExclusive.name,
          discountType: bestExclusive.discountType,
          discountValue: bestExclusive.discountValue,
          amount: bestExclusive.amount,
          priority: bestExclusive.priority,
        },
      ],
    };
  }

  return {
    totalAutomaticDiscount: Math.min(cartSubtotal, stackTotal),
    appliedDiscounts: stackedList.map(({ id, name, discountType, discountValue, amount, priority }) => ({
      id,
      name,
      discountType,
      discountValue,
      amount,
      priority,
    })),
  };
};
