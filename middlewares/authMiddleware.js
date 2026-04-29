import jwt from "jsonwebtoken";
import User from "../models/user.js";
import ApiError from "../utils/apiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const authMiddleware = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw ApiError.unauthorized("Unauthorized , Please Login Again");
  }

  const token = authHeader.split(" ")[1];

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    throw ApiError.unauthorized("Token expired or invalid");
  }
  const user = await User.findById(decoded.id).select("-password");

  if (!user) {
    throw ApiError.unauthorized("Invalid Token Please Login Again");
  }

  req.user = user;
  next();
});

export default authMiddleware;
