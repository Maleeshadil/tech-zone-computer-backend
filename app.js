import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import { connectDB } from './config/db.js';
import authRouter from './routers/authRoute.js';
import errorHandler from './middlewares/errorHandlerMiddleware.js';


dotenv.config();

const app = express();

// Connect to the database
connectDB();

// Middleware
app.use(cors(
  {
    origin: process.env.FRONTEND_URL, // Frontend URL
    credentials: true, // Allow cookies to be sent with requests
  }
));
app.use(express.json());
app.use(cookieParser());

// Routes
// TODO: Add your API routes here
app.use('/api/auth', authRouter);

// Error handler (must be last)
app.use(errorHandler);


export default app;