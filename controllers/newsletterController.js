import Subscriber from "../models/subscriber.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import sendEmail from "../services/emailService.js";

// POST /api/newsletter/subscribe
export const subscribeNewsletter = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw ApiError.badRequest("Please enter a valid email address");
  }

  const existing = await Subscriber.findOne({ email });
  if (existing && existing.isSubscribed) {
    return res
      .status(200)
      .json(
        ApiResponse.success(
          { email, alreadySubscribed: true },
          "You are already subscribed to Tech Zone updates!",
        ),
      );
  }

  if (existing) {
    existing.isSubscribed = true;
    await existing.save();
  } else {
    await Subscriber.create({ email, isSubscribed: true });
  }

  try {
    await sendEmail({
      to: email,
      subject: "Welcome to Tech Zone Newsletter!",
      html: `
        <div style="font-family: Arial, sans-serif; background:#050814; color:#e2e8f0; padding:24px; border-radius:12px;">
          <h2 style="color:#ffffff; margin-top:0;">Thanks for subscribing to TECH ZONE!</h2>
          <p style="line-height:1.6;">You're now subscribed to receive the latest tech arrivals, exclusive coupon codes, and special offers from Tech Zone Computer Solutions.</p>
          <p style="color:#94a3b8; font-size:12px; margin-top:20px;">Tech Zone Computer Solutions</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Newsletter welcome email failed:", err.message);
  }

  return res
    .status(201)
    .json(
      ApiResponse.success(
        { email },
        "Successfully subscribed to our newsletter!",
      ),
    );
});
