import User from "../models/user.js";
import Token from "../models/token.js";
import {
  generateAccessToken,
  generateRefreshToken,
  generateResetToken,
} from "../utils/generateToken.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import sendEmail from "../services/emailService.js";
import resetPasswordTemplate from "../templates/resetPasswordTemplate.js";
import axios from "axios";

// User registration
export const register = asyncHandler(async (req, res) => {
  const { email, firstName, lastName, password } = req.body;

  // Check if the user already exists
  const user = await User.findOne({ email });
  if (user) {
    throw ApiError.badRequest("User already exists");
  }

  // Create a new user
  const newUser = new User({
    email,
    firstName,
    lastName,
    password,
  });

  await newUser.save();

  res
    .status(201)
    .json(ApiResponse.success(newUser, "User registered successfully"));
});

// User login
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Check if the user exists
  const user = await User.findOne({ email });
  if (!user) {
    throw ApiError.badRequest("Invalid credentials");
  }

  // Check if the password is correct
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw ApiError.badRequest("Invalid credentials");
  }

  // Generate tokens
  const accessToken = generateAccessToken(user);
  const refreshToken = await generateRefreshToken(user);

  //Send refresh token as HTTP-only cookie
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: false,
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json(
    ApiResponse.success({
      accessToken,
      user: {
        name: user.firstName,
        email: user.email,
        isAdmin: user.isAdmin,
      },
      message: "Login successful",
    }),
  );
});

export const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if (refreshToken) {
    const hashedRefreshToken = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // Remove the refresh token from the database
    await Token.deleteOne({ token: hashedRefreshToken });
  }

  // Clear the refresh token cookie
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: false,
    sameSite: "strict",
    path: "/",
  });

  res.json(ApiResponse.success(null, "Logged out successfully"));
});

export const getUserData = asyncHandler(async (req, res) => {
  if (req.user == null) {
    console.log("Current login In User :", req.user);
    throw ApiError.unauthorized("User not authenticated");
  } else {
    res.json(ApiResponse.success(req.user, "User data retrieved successfully"));
  }
});

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  //Check cookie exists
  if (!refreshToken) {
    throw ApiError.unauthorized("No refresh token provided");
  }

  //Verify JWT FIRST
  let decoded;

  try {
    decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch (error) {
    // Remove invalid/expired token cookie
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/",
    });

    // Handle expired token
    if (error.name === "TokenExpiredError") {
      throw ApiError.unauthorized("Refresh token expired");
    }

    // Handle invalid token
    throw ApiError.unauthorized("Invalid refresh token");
  }

  // Hash the refresh token
  const hashedRefreshToken = crypto
    .createHash("sha256")
    .update(refreshToken)
    .digest("hex");

  // Find the token document that contains the hashed refresh token
  const tokenDoc = await Token.findOne({
    token: hashedRefreshToken,
  });

  //Token not found in DB — clear the stale cookie so it doesn't keep retrying
  if (!tokenDoc) {
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/",
    });
    throw ApiError.unauthorized("Invalid refresh token");
  }

  // Check token expiration in DB
  if (tokenDoc.expiresAt < new Date()) {
    // Remove expired token from DB
    await Token.deleteOne({
      _id: tokenDoc._id,
    });

    res.clearCookie("refreshToken");

    throw ApiError.unauthorized("Refresh token expired");
  }

  // Find user
  const user = await User.findById(decoded.userId).select("-password");
  if (!user) {
    throw ApiError.notFound("User not found");
  }

  // Generate new tokens
  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = await generateRefreshToken(user);

  // revoke the old refresh token
  await Token.deleteOne({ token: hashedRefreshToken });

  // Send the new refresh token as an HTTP-only cookie
  res.cookie("refreshToken", newRefreshToken, {
    httpOnly: true,
    secure: false,
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json(
    ApiResponse.success({
      accessToken: newAccessToken,
      user: {
        name: user.firstName,
        email: user.email,
        isAdmin: user.isAdmin,
      },
      message: "Token refreshed successfully",
    }),
  );
});

export function isAdmin(req) {
  if (req.user == null) {
    return false;
  }
  if (req.user.isAdmin) {
    return true;
  } else {
    return false;
  }
}

// Google OAuth login using official Google API endpoint
export const googleLogin = asyncHandler(async (req, res) => {
  const { access_token } = req.body;

  if (!access_token) {
    throw ApiError.badRequest("Google access token is required");
  }

  try {
    // Verify token and get user info from Google API
    const response = await axios.get(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      },
    );

    const googleUser = response.data;

    const { email, given_name, family_name, picture, email_verified } =
      googleUser;

    // Check if user exists
    const user = await User.findOne({ email });

    if (!user) {
      // Create new user if not exists
      const newUser = new User({
        email,
        firstName: given_name,
        lastName: family_name,
        password: "google-oauth",
        isEmailVerified: true,
        image: picture,
      });
      await newUser.save();

      // Generate tokens
      const accessToken = generateAccessToken(newUser);
      const refreshToken = await generateRefreshToken(newUser);

      //Send refresh token as HTTP-only cookie
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.status(200).json(
        ApiResponse.success({
          message: "Google login successful",
          accessToken,
          user: {
            name: newUser.firstName,
            email: newUser.email,
            isAdmin: false,
          },
        }),
      );
    } else {
      // Generate tokens
      const accessToken = generateAccessToken(user);
      const refreshToken = await generateRefreshToken(user);

      //Send refresh token as HTTP-only cookie
      res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.status(200).json(
        ApiResponse.success({
          message: "Google login successful",
          accessToken,
          user: {
            name: user.firstName,
            email: user.email,
            isAdmin: user.isAdmin,
          },
        }),
      );
    }
  } catch (error) {
    console.error("Google auth error:", error.response?.data || error.message);
    throw ApiError.unauthorized("Google authentication failed");
  }
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  console.log("Reset email", email);

  const user = await User.findOne({ email });

  if (!user) {
    throw ApiError.notFound("User not found");
  }

  const resetToken = generateResetToken();

  //hash the reset token
  const hashToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  //Save hashToken
  user.resetPasswordToken = hashToken;

  // Expire in 10 mins
  user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;

  await user.save();

  // Frontend reset URL
  const resetUrl = `http://localhost:5173/reset-password/${resetToken}`;

  console.log("Reset URL:", resetUrl);

  try {
    await sendEmail({
      to: user.email,
      subject: "Password Reset Request",
      html: resetPasswordTemplate(resetUrl),
    });

    res
      .status(200)
      .json(ApiResponse.success({}, "Password reset link sent to your email"));
  } catch (error) {
    console.error("Email sending error:", error);

    // Clear reset fields if email sending fails
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    throw ApiError.internal(
      "Failed to send password reset email: " + error.message,
    );
  }
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;

  //Hash incoming token
  const hashToken = crypto.createHash("sha256").update(token).digest("hex");

  // Find user by token only
  const user = await User.findOne({
    resetPasswordToken: hashToken,
  });

  // Invalid token
  if (!user) {
    return res
      .status(400)
      .json(ApiResponse.invalidToken("INVALID_TOKEN", "Invalid reset link"));
  }

  // Expired token
  if (user.resetPasswordExpire < Date.now()) {
    // Cleanup
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();
    return res
      .status(400)
      .json(ApiResponse.linkExpired("TOKEN_EXPIRED", "Reset link has expired"));
  }

  try {
    user.password = password;

    // Remove reset field
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    res.status(200).json(ApiResponse.success({}, "Password reset successful"));
  } catch (error) {
    throw ApiError.internal("Failed to reset password");
  }
});

export const verifyResetToken = asyncHandler(async (req, res) => {
  const { token } = req.params;

  // Hash incoming token
  const hashToken = crypto.createHash("sha256").update(token).digest("hex");

  // Find user
  const user = await User.findOne({
    resetPasswordToken: hashToken,
  });

  // Invalid token
  if (!user) {
    return res
      .status(400)
      .json(ApiResponse.invalidToken("INVALID_TOKEN", "Invalid reset link"));
  }

  // Expired token
  if (user.resetPasswordExpire < Date.now()) {
    // cleanup
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    return res
      .status(400)
      .json(ApiResponse.linkExpired("TOKEN_EXPIRED", "Reset link has expired"));
  }

  return res.status(200).json(ApiResponse.success({}, "Token valid"));
});
