import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { connectDB } from "./config/db.js";
import authRouter from "./routers/authRoute.js";
import productRouter from "./routers/productRoute.js";
import errorHandler from "./middlewares/errorHandlerMiddleware.js";

dotenv.config();

const app = express();

app.use(express.json());
app.use(cookieParser());

// Connect to the database
connectDB();

// Middleware
app.use(
  cors({
    origin: ["http://localhost:5173", "http://192.168.1.196:5173/"], // Frontend URL
    credentials: true, // Allow cookies to be sent with requests
  }),
);

// Routes
// TODO: Add your API routes here
app.use("/api/auth", authRouter);
app.use("/api/products", productRouter);

// Error handler (must be last)
app.use(errorHandler);

export default app;
