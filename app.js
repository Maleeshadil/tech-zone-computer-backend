import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { connectDB } from "./config/db.js";
import authRouter from "./routers/authRoute.js";
import adminProductRoutes from './routers/adminProductRoute.js'
import adminCustomerRoutes from './routers/adminCustomerRoute.js'
import customerProductRoutes from './routers/customerProductRoute.js'
import orderRoutes from './routers/orderRoute.js'
import couponRoutes from './routers/couponRoute.js'
import automaticDiscountRoutes from './routers/automaticDiscountRoute.js'
import reviewRoutes from './routers/reviewRoute.js'
import newsletterRoutes from './routers/newsletterRoute.js'
import locationRoutes from './routers/locationRoute.js'
import settingsRoutes from './routers/settingsRoute.js'
import errorHandler from "./middlewares/errorHandlerMiddleware.js";
import authMiddleware from "./middlewares/authMiddleware.js";
import { adminOnly } from "./middlewares/adminMiddleware.js";
import { sseHandler } from "./utils/realtimeEvents.js";
dotenv.config();

const app = express();

// Connect to the database
connectDB();

// Middleware
app.use(
  cors({
    origin: ["http://localhost:5173", "http://192.168.1.196:5173", process.env.CLIENT_URL,],
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

// Routes
app.get("/api/events", sseHandler);
app.use("/api/auth", authRouter);
app.use("/api/admin/products",authMiddleware,adminOnly, adminProductRoutes);
app.use("/api/admin/customers", authMiddleware, adminOnly, adminCustomerRoutes);
app.use("/api/products", customerProductRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/automatic-discounts", automaticDiscountRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/newsletter", newsletterRoutes);
app.use("/api/locations", locationRoutes);
app.use("/api/settings", settingsRoutes);

// Error handler (must be last)
app.use(errorHandler);

export default app;
