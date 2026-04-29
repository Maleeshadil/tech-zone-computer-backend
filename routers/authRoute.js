import express from "express";
import { login, register , refreshToken, googleAuth } from "../controllers/authController.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/refresh-token", refreshToken);
authRouter.post("/google", googleAuth);

export default authRouter;
