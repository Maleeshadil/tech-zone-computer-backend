import express from "express";
import {
  getAdminCustomers,
  updateAdminCustomer,
  deleteAdminCustomer,
} from "../controllers/adminCustomerController.js";

const router = express.Router();

router.get("/", getAdminCustomers);
router.patch("/:id", updateAdminCustomer);
router.delete("/:id", deleteAdminCustomer);

export default router;
