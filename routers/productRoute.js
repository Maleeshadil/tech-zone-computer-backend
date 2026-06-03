import {
  createProduct,
  getAllProducts,
  updateProduct,
  deleteProduct,
  getProductById,
  searchProduct,
} from "../controllers/productController.js";
import express from "express";

const productRouter = express.Router();

productRouter.post("/", createProduct);
productRouter.get("/", getAllProducts);
productRouter.put("/:productId", updateProduct);
productRouter.delete("/:productId", deleteProduct);
productRouter.get("/:productId", getProductById);
productRouter.get("/search/:query", searchProduct);

export default productRouter;
