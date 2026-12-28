import StoreSettings from "../models/storeSettings.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/apiResponse.js";
import { broadcastRealtimeEvent } from "../utils/realtimeEvents.js";

const getOrCreateSettings = async () => {
  let settings = await StoreSettings.findOne({ key: "default" });
  if (!settings) {
    settings = await StoreSettings.create({ key: "default" });
  }
  return settings;
};

// GET /api/settings/public
export const getPublicSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();
  return res.status(200).json(
    ApiResponse.success(
      {
        general: settings.general,
        localization: settings.localization,
        preferences: settings.preferences,
        contact: settings.contact,
        shipping: settings.shipping,
        payment: settings.payment,
        orders: settings.orders,
        reviews: settings.reviews,
      },
      "Public settings fetched successfully",
    ),
  );
});

// GET /api/settings/admin
export const getAdminSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();
  return res
    .status(200)
    .json(ApiResponse.success(settings, "Settings fetched successfully"));
});

// PUT /api/settings/admin
export const updateAdminSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();
  const editableSections = [
    "general",
    "localization",
    "preferences",
    "contact",
    "shipping",
    "payment",
    "orders",
  ];

  for (const section of editableSections) {
    if (req.body[section] && typeof req.body[section] === "object") {
      settings[section] = {
        ...(settings[section]?.toObject
          ? settings[section].toObject()
          : settings[section]),
        ...req.body[section],
      };
    }
  }

  // Notification Settings: only Admin Alert Email can be changed
  if (
    req.body.notifications &&
    typeof req.body.notifications === "object" &&
    req.body.notifications.adminAlertEmail !== undefined
  ) {
    settings.notifications = {
      ...(settings.notifications?.toObject
        ? settings.notifications.toObject()
        : settings.notifications),
      adminAlertEmail: String(req.body.notifications.adminAlertEmail || "").trim(),
    };
  }

  await settings.save();
  broadcastRealtimeEvent("settings:updated");

  return res
    .status(200)
    .json(ApiResponse.success(settings, "Settings saved successfully"));
});

// POST /api/settings/admin/reset
export const resetAdminSettings = asyncHandler(async (req, res) => {
  await StoreSettings.deleteOne({ key: "default" });
  const fresh = await StoreSettings.create({ key: "default" });
  broadcastRealtimeEvent("settings:updated");
  return res
    .status(200)
    .json(ApiResponse.success(fresh, "Settings reset to defaults"));
});
