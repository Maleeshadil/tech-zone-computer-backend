import jwt from "jsonwebtoken";
import Token from "../models/token.js";
import crypto from "crypto";

export const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      name: user.name,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.ACCESS_TOKEN_EXP || "15m",
    },
  );
};

export const generateRefreshToken =  async (user) => {
  const refreshToken = jwt.sign(
    {
      userId: user._id,
      name: user.name,
      role: user.role,
    },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: process.env.REFRESH_TOKEN_EXP || "7d",
    },
  );

  const expiredAt = new Date();

  // Set expiration to 7 days from now
  expiredAt.setDate(expiredAt.getDate() + 7);

  // Hash the refresh token before saving
  const hashedRefreshToken = crypto
    .createHash("sha256")
    .update(refreshToken)
    .digest("hex");

  await Token.create({
    userId: user._id,
    token: hashedRefreshToken,
    expiresAt: expiredAt,
  });

  return refreshToken;
};

export const generateResetToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

