import jwt from "jsonwebtoken";
import User from "../models/user.js";
import ApiError from "../utils/apiError.js";

// Middleware to protect routes and authenticate users
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new ApiError.unauthorized("Unauthorized , Please Login Again");
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find the user associated with the token
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      throw new ApiError.notFound("User not found");
    }

    // Attach user information to the request object
    req.user = user;

    next();
  } catch (error) {
    throw new ApiError.unauthorized(
      "Invalid or expired token, Please Login Again",
    );
  }
};

export default authMiddleware;
