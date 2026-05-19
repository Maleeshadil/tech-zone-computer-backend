class ApiResponse {
  static success(data, message = "Success") {
    return {
      success: true,
      message,
      data,
    };
  }

  static internal(message = "Internal server error", data = null) {
    return {
      success: false,
      message,
      data,
    };
  }
}

export default ApiResponse;

// static paginated(data, page, limit, total, message = "Success") {
  //   const totalPages = Math.ceil(total / limit);

  //   return {
  //     success: true,
  //     message,
  //     data,
  //     pagination: {
  //       page: parseInt(page),
  //       limit: parseInt(limit),
  //       total,
  //       totalPages,
  //       hasNextPage: page < totalPages,
  //       hasPrevPage: page > 1,
  //     },
  //   };
  // }
