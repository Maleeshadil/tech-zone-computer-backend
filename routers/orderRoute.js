import express from "express";
import {
  createOrder,
  getMyOrders,
  getAdminOrders,
  getAdminDashboard,
  getAdminReports,
  getAdminNotifications,
  markAllAdminNotificationsRead,
  markAdminNotificationRead,
  getAdminOrderById,
  updateAdminOrderStatus,
} from "../controllers/orderController.js";

const router = express.Router();

router.post("/", createOrder);
router.get("/my-orders", getMyOrders);

router.get("/admin/dashboard", getAdminDashboard);
router.get("/admin/reports", getAdminReports);
router.get("/admin/notifications", getAdminNotifications);
router.patch("/admin/notifications/read-all", markAllAdminNotificationsRead);
router.get("/admin", getAdminOrders);
router.get("/admin/:id", getAdminOrderById);
router.patch("/admin/:id/read", markAdminNotificationRead);
router.patch("/admin/:id/status", updateAdminOrderStatus);

export default router;
