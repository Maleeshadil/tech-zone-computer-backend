import Product from "../models/product.js";
import ApiError from "../utils/apiError.js";
import ApiResponse from "../utils/apiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { isAdmin } from "./authController.js";
import { getNextSequence } from "../utils/sequenceHelper.js";

export const createProduct = asyncHandler(async (req, res) => {
  // if (!isAdmin(req)) {
  //     throw ApiError.unauthorized("Access denied. only for admin")
  //     return
  // }

  const {
    name,
    altName,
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
    altName: altName,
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
  });

  await product.save();

  res
    .status(201)
    .json(ApiResponse.success(product, "Product created successfully."));
});

export const getAllProducts = asyncHandler(async (req, res) => {
  const products = await Product.find();

  if (!products || products.length === 0) {
    throw ApiError.notFound("No products found in the database.");
  }

  res
    .status(200)
    .json(ApiResponse.success(products, "Products retrieved successfully."));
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
  } = req.body;

  const updatedProduct = await Product.findOneAndUpdate(
    { productId: productId },
    {
      name,
      altName,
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
    },
    { new: true, runValidators: true },
  );

  if (!updatedProduct) {
    throw ApiError.notFound("Product not found. Unable to update.");
  }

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

  res
    .status(200)
    .json(ApiResponse.success({}, "Product deleted successfully."));
});

export const getProductById = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  const product = await Product.findOne({ productId });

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
