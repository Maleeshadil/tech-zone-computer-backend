import {
  createProduct,
  getAllProducts,
  updateProduct,
  deleteProduct,
  getProductById,
  searchProduct,
} from "../controllers/productController.js";
import express from "express";

const router = express.Router();

router.post("/", createProduct);
router.get("/", getAllProducts);
router.get("/:productId", getProductById);
router.put("/:productId", updateProduct);
router.delete("/:productId", deleteProduct);
router.get("/search/:query", searchProduct);

export default router;
