import mongoose from "mongoose";

const specificationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true,
    unique: true,
  },
  name: {
    type: String,
    required: true,
  },
  altNames: {
    type: [String],
    required: false,
    default: [],
  },
  price: {
    type: Number,
    required: true,
  },
  labelledPrice: {
    type: Number,
    required: true,
  },
  description: {
    type: String,
    required: false,
  },
  images: {
    type: [String],
    required: true,
    default: [
      "/images/default-product-01.png",
      "/images/default-product-02.png",
    ],
  },
  brand: {
    type: String,
    required: false,
  },
  model: {
    type: String,
    required: false,
  },
  category: {
    type: String,
    required: true,
  },
  specifications: {
    type: [specificationSchema],
    default: [],
  },
  isAvailable: {
    type: Boolean,
    required: true,
    default: true,
  },
  isNewArrival: {
    type: Boolean,
    required: true,
    default: false,
  },
  stock: {
    type: Number,
    required: true,
    default: 0,
  },
});

const Product = mongoose.model("Product", productSchema);

export default Product;
