import ApiError from "../utils/apiError.js";

const errorHandler = (err, req, res, next) => {
  // Don't log 401 errors — they are expected auth flow (not logged in, expired tokens, etc.)
  if (!(err instanceof ApiError && err.statusCode === 401)) {
    console.error(err);
  }

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      ...err.toResponse(),
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
};

export default errorHandler;
