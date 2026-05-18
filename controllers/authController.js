import User from "../models/user.js";
import Token from "../models/token.js";
import {
  generateAccessToken,
  generateRefreshToken,
} from "../utils/generateToken.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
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
      message: "Login successful",
      accessToken,
      user: {
        name: user.firstName,
        email: user.email,
        isAdmin: user.isAdmin,
      },
    }),
  );
});

export const logout = asyncHandler(async (req, res) => {
  try {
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
    });

    res.json(ApiResponse.success("Logged out successfully",null));
  } catch (error) {
    res
      .status(500)
      .json(ApiResponse.internal("Server error during logout", { message: error.message }));
  }
});

export const refreshTokenHandler = asyncHandler (async (req, res) => {
  try {
    const refreshToken  = req.cookies.refreshToken;

    if (!refreshToken) {
      throw ApiError.notFound("No refresh token provided");
    }

    const hashedRefreshToken = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // Find the token document that contains the hashed refresh token
    const tokenDoc = await Token.findOne({
      token: hashedRefreshToken,
    });

    if (!tokenDoc) {
      throw ApiError.badRequest("Invalid refresh token");
    }

    // Verify the refresh token and find the corresponding user
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    const user = await User.findById(decoded.userId).select("-password");

    if (!user) {
      throw ApiError.notFound("User not found");
    }

    // revoke the old refresh token
    await Token.deleteOne({ token: hashedRefreshToken });

    // Generate new tokens
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = await generateRefreshToken(user);

    // Send the new refresh token as an HTTP-only cookie
    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json(
      ApiResponse.success("Tokens refreshed successfully", {
        accessToken: newAccessToken,
      }),
    );
  } catch (error) {
      res
        .status(500)
        .json(ApiResponse.internal("Server error during token refresh", { message: error.message }));
  }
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
export const googleAuth = asyncHandler(async (req, res) => {
  const { access_token } = req.body;

  if (!access_token) {
    throw ApiError.badRequest("Google access token is required");
  }

  try {
    // Verify token and get user info from Google API
    const { data: googleUser } = await axios.get(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      },
    );

    const {
      sub: googleId,
      email,
      given_name,
      family_name,
      picture,
      email_verified,
    } = googleUser;

    if (!email) {
      throw ApiError.badRequest("Email not provided by Google");
    }

    // Check if user exists
    let user = await User.findOne({ $or: [{ googleId }, { email }] });

    if (user) {
      // Update googleId if user exists but doesn't have it
      if (!user.googleId) {
        user.googleId = googleId;
        user.image = picture || user.image;
        user.isEmailVerified = email_verified || user.isEmailVerified;
        await user.save();
      }
    } else {
      // Create new user
      user = new User({
        email,
        firstName: given_name || "User",
        lastName: family_name || "",
        googleId,
        image: picture,
        isEmailVerified: email_verified || true,
      });
      await user.save();
    }

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Hash the refresh token
    const hashedRefreshToken = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // Save or update refresh token
    let tokenDoc = await Token.findOne({ user: user._id });
    if (tokenDoc) {
      tokenDoc.refreshToken = [{ token: hashedRefreshToken }];
      await tokenDoc.save();
    } else {
      tokenDoc = new Token({
        user: user._id,
        refreshToken: [{ token: hashedRefreshToken }],
      });
      await tokenDoc.save();
    }

    // Send refresh token as HTTP-only cookie
    res.cookie("refreshToken", hashedRefreshToken, {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const data = {
      accessToken,
      user: {
        name: user.firstName,
        email: user.email,
        isAdmin: user.isAdmin,
      },
    };

    res.status(200).json(
      ApiResponse.success({
        message: "Google login successful",
        data,
      }),
    );
  } catch (error) {
    console.error("Google auth error:", error.response?.data || error.message);
    if (error instanceof ApiError) {
      throw error;
    }
    throw ApiError.unauthorized("Google authentication failed");
  }
});
