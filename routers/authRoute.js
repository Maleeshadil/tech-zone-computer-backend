import express from "express";
import {
  login,
  register,
  refresh,
  googleLogin,
  forgotPassword,
  resetPassword,
  verifyResetToken,
} from "../controllers/authController.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.get("/refresh-token", refresh);
authRouter.post("/googleLogin", googleLogin);
authRouter.post("/forgot-password", forgotPassword);
authRouter.put("/reset-password/:token", resetPassword);
authRouter.get("/verify-reset-token/:token", verifyResetToken);


export default authRouter;
