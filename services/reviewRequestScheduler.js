import Order from "../models/order.js";
import sendEmail from "./emailService.js";
import reviewRequestTemplate from "../templates/reviewRequestTemplate.js";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 60 * 60 * 1000; // Run every 1 hour

export const processDueReviewRequests = async () => {
  try {
    const now = Date.now();
    const minDeliveredTime = new Date(now - SEVEN_DAYS_MS);
    const maxDeliveredTime = new Date(now - THREE_DAYS_MS);

    const dueOrders = await Order.find({
      status: "Delivered",
      reviewRequestSent: { $ne: true },
      $or: [
        {
          deliveredAt: {
            $gte: minDeliveredTime,
            $lte: maxDeliveredTime,
          },
        },
        {
          deliveredAt: null,
          updatedAt: {
            $gte: minDeliveredTime,
            $lte: maxDeliveredTime,
          },
        },
      ],
    }).lean();

    if (!dueOrders.length) return;

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

    for (const order of dueOrders) {
      const recipient = order?.shippingInfo?.email;
      if (!recipient) continue;

      try {
        await sendEmail({
          to: recipient,
          subject: "How are your new products?",
          html: reviewRequestTemplate(order, frontendUrl),
        });

        await Order.updateOne(
          { _id: order._id },
          {
            $set: {
              reviewRequestSent: true,
              reviewRequestSentAt: new Date(),
            },
          },
        );
      } catch (emailErr) {
        console.error(
          `Failed to send review request email for order ${order.orderNumber}:`,
          emailErr.message,
        );
      }
    }
  } catch (err) {
    console.error("Review request scheduler error:", err.message);
  }
};

export const startReviewRequestScheduler = () => {
  // Run once shortly after startup, then hourly
  setTimeout(() => {
    processDueReviewRequests();
  }, 15000);

  setInterval(() => {
    processDueReviewRequests();
  }, CHECK_INTERVAL_MS);
};
