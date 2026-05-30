import express from "express";
import {
  login,
  logout,
  register,
  refresh,
  googleLogin,
  forgotPassword,
  resetPassword,
  verifyResetToken,
  getUserData,
  updateUserData,
  changePassword,
  deleteAccount,
} from "../controllers/authController.js";
import authMiddleware from "../middlewares/authMiddleware.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/logout", logout);
authRouter.get("/refresh-token", refresh);
authRouter.post("/googleLogin", googleLogin);
authRouter.post("/forgot-password", forgotPassword);
authRouter.put("/reset-password/:token", resetPassword);
authRouter.get("/verify-reset-token/:token", verifyResetToken);
authRouter.get("/me", authMiddleware, getUserData);
authRouter.put("/me", authMiddleware, updateUserData);
authRouter.put("/change-password", authMiddleware, changePassword);
authRouter.delete("/delete-account", authMiddleware, deleteAccount);

export default authRouter;
