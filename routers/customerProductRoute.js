// routes/customerProductRoutes.js

import express from "express";

import {
  getAllProducts,
  getProductBySlug,
  searchProduct,
  getProductByMongooseId,
} from "../controllers/productController.js";

const router = express.Router();

router.get("/", getAllProducts);

router.get("/search/:query", searchProduct);

router.get("/id/:id", getProductByMongooseId);

router.get("/:slug", getProductBySlug);

export default router;
