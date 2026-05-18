import express from "express";
import {
  login,
  register,
  refreshTokenHandler,
  googleAuth,
} from "../controllers/authController.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/refresh-token", refreshTokenHandler);
authRouter.post("/google", googleAuth);

export default authRouter;
