import express from "express";
import {
  login,
  register,
  refresh,
  googleLogin,
} from "../controllers/authController.js";

const authRouter = express.Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.get("/refresh-token", refresh);
authRouter.post("/googleLogin", googleLogin);

export default authRouter;
