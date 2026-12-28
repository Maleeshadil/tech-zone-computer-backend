import Product from "../models/product.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { broadcastRealtimeEvent } from "../utils/realtimeEvents.js";
import { isAdmin } from "./authController.js";
import { getNextSequence } from "../utils/sequenceHelper.js";
import slugify from "slugify";

export const createProduct = asyncHandler(async (req, res) => {
  // if (!isAdmin(req)) {
  //     throw ApiError.unauthorized("Access denied. only for admin")
  //     return
  // }

  const {
    name,
    altName,
    altNames,
    price,
    labelledPrice,
    description,
    images,
    brand,
    model,
    category,
    isAvailable,
    isNewArrival,
    stock,
    specifications,
  } = req.body;

  //Get current date (YYYYMMDD)
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");

  // Counter name resets daily
  const counterName = `product-${today}`;

  //Get sequence
  const sequence = await getNextSequence(counterName);

  //Format: PRD-20260603-0001
  const productId = `PRD-${today}-${String(sequence).padStart(4, "0")}`;

  const existingProduct = await Product.findOne({ productId });

  if (existingProduct) {
    throw ApiError.badRequest("Product with this productId already exists.");
  }

  const product = new Product({
    productId: productId,
    name: name,
    slug: slugify(name, {
      lower: true,
      strict: true,
    }),
    altName: altName,
    altNames: altNames,
    price: price,
    labelledPrice: labelledPrice,
    description: description,
    images: images,
    brand: brand,
    model: model,
    category: category,
    isAvailable: isAvailable,
    isNewArrival: isNewArrival,
    stock: stock,
    specifications: specifications,
  });

  await product.save();
  broadcastRealtimeEvent("products:updated", {
    action: "created",
    productId: product.productId,
    id: String(product._id),
  });

  res
    .status(201)
    .json(ApiResponse.success(product, "Product created successfully."));
});

export const getAllProducts = asyncHandler(async (req, res) => {
  const isAdminRoute = req.baseUrl.includes("/admin");

  // If requesting all products (for admin or counts)
  if (req.query.all === "true" || (isAdminRoute && !req.query.page && !req.query.limit)) {
    const products = await Product.find();
    return res
      .status(200)
      .json(ApiResponse.success(products, "Products retrieved successfully."));
  }

  const {
    page = 1,
    limit = 9,
    search,
    category,
    maxPrice,
    brands,
    inStock,
    outOfStock,
    sortBy,
  } = req.query;

  const query = {};

  // Search filter
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { altNames: { $elemMatch: { $regex: search, $options: "i" } } },
    ];
  }

  // Category filter
  if (category && category !== "All") {
    query.category = { $regex: new RegExp(`^${category}$`, "i") };
  }

  // Max Price filter
  if (maxPrice) {
    query.price = { $lte: Number(maxPrice) };
  }

  // Brands filter (comma-separated)
  if (brands) {
    const brandList = brands.split(",").map((b) => b.trim()).filter(Boolean);
    if (brandList.length > 0) {
      query.brand = { $in: brandList.map((b) => new RegExp(`^${b}$`, "i")) };
    }
  }

  // Availability filter
  if (inStock === "true" && outOfStock === "false") {
    query.isAvailable = true;
  } else if (inStock === "false" && outOfStock === "true") {
    query.isAvailable = false;
  } else if (inStock === "false" && outOfStock === "false") {
    query.isAvailable = null;
  }

  const pageNum = parseInt(page) || 1;
  const limitNum = parseInt(limit) || 9;
  const skip = (pageNum - 1) * limitNum;

  // Sorting
  let sortQuery = {};
  if (sortBy === "price-low") {
    sortQuery = { price: 1 };
  } else if (sortBy === "price-high") {
    sortQuery = { price: -1 };
  } else if (sortBy === "name") {
    sortQuery = { name: 1 };
  } else {
    sortQuery = { _id: -1 }; // newest
  }

  const total = await Product.countDocuments(query);
  const products = await Product.find(query)
    .sort(sortQuery)
    .skip(skip)
    .limit(limitNum);

  res
    .status(200)
    .json(
      ApiResponse.paginated(
        products,
        pageNum,
        limitNum,
        total,
        "Products retrieved successfully."
      )
    );
});

export const updateProduct = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  // if (!isAdmin(req)) {
  //     throw ApiError.unauthorized("Access denied. only for admin")
  //     return
  // }

  const {
    name,
    altName,
    altNames,
    price,
    labelledPrice,
    description,
    images,
    brand,
    model,
    category,
    isAvailable,
    isNewArrival,
    stock,
    specifications,
  } = req.body;

  const updatedProduct = await Product.findOneAndUpdate(
    { productId: productId },
    {
      name,
      altName,
      altNames,
      price,
      labelledPrice,
      description,
      images,
      brand,
      model,
      category,
      isAvailable,
      isNewArrival,
      stock,
      specifications,
    },
    { new: true, runValidators: true },
  );

  if (!updatedProduct) {
    throw ApiError.notFound("Product not found. Unable to update.");
  }

  broadcastRealtimeEvent("products:updated", {
    action: "updated",
    productId: updatedProduct.productId,
    id: String(updatedProduct._id),
  });

  res
    .status(200)
    .json(ApiResponse.success(updatedProduct, "Product updated successfully."));
});

export const deleteProduct = asyncHandler(async (req, res) => {
  // if (!isAdmin(req)) {
  //     throw ApiError.unauthorized("Access denied. only for admin")
  //     return
  // }

  const { productId } = req.params;

  const product = await Product.findOne({ productId });

  if (!product) {
    throw ApiError.notFound("Product not found. Unable to delete.");
  }

  await Product.findOneAndDelete({ productId });
  broadcastRealtimeEvent("products:updated", {
    action: "deleted",
    productId,
    id: String(product._id),
  });

  res
    .status(200)
    .json(ApiResponse.success({}, "Product deleted successfully."));
});

export const getProductById = asyncHandler(async (req, res) => {
  const {productId} = req.params;

  const product = await Product.findOne({ productId });

  if (!product) {
    throw ApiError.notFound("Product not found.");
  }

  res
    .status(200)
    .json(ApiResponse.success(product, "Product retrieved successfully."));
});

export const getProductBySlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;

  const product = await Product.findOne({ slug });

  if (!product) {
    throw ApiError.notFound("Product not found.");
  }

  res
    .status(200)
    .json(ApiResponse.success(product, "Product retrieved successfully."));
});

export const searchProduct = asyncHandler(async (req, res) => {
  const { query } = req.params;

  const products = await Product.find({
    $or: [
      { name: { $regex: query, $options: "i" } },
      { description: { $regex: query, $options: "i" } },
      { altNames: { $elemMatch: { $regex: query, $options: "i" } } },
    ],
  });

  if (!products || products.length === 0) {
    return res
      .status(200)
      .json(ApiResponse.success([], "No products found matching your search."));
  }

  res
    .status(200)
    .json(ApiResponse.success(products, "Products found successfully."));
});

export const getProductByMongooseId = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const product = await Product.findById(id);

  if (!product) {
    throw ApiError.notFound("Product not found.");
  }

  res
    .status(200)
    .json(ApiResponse.success(product, "Product retrieved successfully."));
});
