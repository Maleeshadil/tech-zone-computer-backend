import mongoose from "mongoose";

const storeSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
    },
    general: {
      storeName: { type: String, default: "TECH ZONE" },
      storeTagline: {
        type: String,
        default: "Your Trusted Computer Store in Sri Lanka",
      },
      storeDescription: {
        type: String,
        default:
          "TECH ZONE offers a wide range of computers, laptops, components, and accessories at competitive prices with island-wide delivery.",
      },
      storeEmail: { type: String, default: "info@techzone.lk" },
      storePhone: { type: String, default: "+94 77 123 4567" },
      storeLogo: { type: String, default: "/footer_logo_1.png" },
      favicon: { type: String, default: "/favicon.png" },
    },
    localization: {
      defaultLanguage: { type: String, default: "English" },
      currency: { type: String, default: "Sri Lankan Rupee (LKR)" },
      dateFormat: { type: String, default: "DD MMM, YYYY (e.g. 26 Sep, 2025)" },
      timeZone: { type: String, default: "(GMT+05:30) Sri Lanka" },
    },
    preferences: {
      allowCustomerRegistration: { type: Boolean, default: true },
      allowGuestCheckout: { type: Boolean, default: false },
      showProductStock: { type: Boolean, default: true },
      enableProductReviews: { type: Boolean, default: true },
      requireReviewApproval: { type: Boolean, default: true },
      maintenanceMode: { type: Boolean, default: false },
    },
    contact: {
      streetAddress: { type: String, default: "123 Tech Street, Digital City" },
      city: { type: String, default: "Colombo" },
      district: { type: String, default: "Colombo" },
      postalCode: { type: String, default: "00300" },
      supportEmail: { type: String, default: "support@techzone.lk" },
      salesEmail: { type: String, default: "sales@techzone.lk" },
      hotline: { type: String, default: "+94 77 123 4567" },
      whatsapp: { type: String, default: "+94 77 123 4567" },
      workingHours: { type: String, default: "Mon-Sat : 9:00 AM - 6:00 PM" },
      facebookUrl: { type: String, default: "https://www.facebook.com/techzone" },
      instagramUrl: { type: String, default: "https://www.instagram.com/techzone" },
    },
    shipping: {
      standardEnabled: { type: Boolean, default: true },
      standardLabel: { type: String, default: "Standard Delivery" },
      standardFee: { type: Number, default: 490 },
      standardEta: { type: String, default: "2-3 working days" },
      expressEnabled: { type: Boolean, default: true },
      expressLabel: { type: String, default: "Express Delivery" },
      expressFee: { type: Number, default: 990 },
      expressEta: { type: String, default: "1 working day" },
      freeShippingEnabled: { type: Boolean, default: false },
      freeShippingThreshold: { type: Number, default: 50000 },
    },
    payment: {
      cardEnabled: { type: Boolean, default: true },
      ezcashEnabled: { type: Boolean, default: true },
      bankTransferEnabled: { type: Boolean, default: true },
      codEnabled: { type: Boolean, default: true },
      bankName: { type: String, default: "Commercial Bank of Ceylon" },
      accountName: { type: String, default: "Tech Zone Computer Solutions" },
      accountNumber: { type: String, default: "100023456789" },
      bankBranch: { type: String, default: "Colombo Main Branch" },
    },
    orders: {
      orderPrefix: { type: String, default: "TZ" },
      minimumOrderAmount: { type: Number, default: 0 },
      allowOrderCancellation: { type: Boolean, default: true },
      returnWindowDays: { type: Number, default: 7 },
      sendOrderConfirmationEmail: { type: Boolean, default: true },
    },
    reviews: {
      enableProductReviews: { type: Boolean, default: true },
      enableStoreReviews: { type: Boolean, default: true },
      requireApproval: { type: Boolean, default: true },
      verifiedBuyersOnly: { type: Boolean, default: true },
      requestEmailMinDays: { type: Number, default: 3 },
      requestEmailMaxDays: { type: Number, default: 7 },
      allowCustomerEditDelete: { type: Boolean, default: true },
    },
    notifications: {
      adminOrderAlert: { type: Boolean, default: true },
      adminAlertEmail: { type: String, default: "admin@techzone.lk" },
      newCustomerAlert: { type: Boolean, default: true },
      lowStockAlert: { type: Boolean, default: true },
      lowStockThreshold: { type: Number, default: 10 },
      newReviewAlert: { type: Boolean, default: true },
      newsletterWelcomeEmail: { type: Boolean, default: true },
    },
    security: {
      requireEmailVerification: { type: Boolean, default: true },
      sessionTimeoutMinutes: { type: Number, default: 120 },
      twoFactorNotice: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

const StoreSettings = mongoose.model("StoreSettings", storeSettingsSchema);

export default StoreSettings;
