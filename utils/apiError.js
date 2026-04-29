class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }

  static badRequest(message = "Bad Request") {
    return new ApiError(400, message);
  }

  static notFound(message = "Resource Not Found") {
    return new ApiError(404, message);
  }

  static unauthorized(message = "Unauthorized") {
    return new ApiError(401, message);
  }

  static internal(message = "Internal Server Error") {
    return new ApiError(500, message);
  }

  toResponse() {
    return {
      success: false,
      message: this.message,
    };
  }
}

export default ApiError;