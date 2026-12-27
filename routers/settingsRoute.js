import express from "express";
import {
  getPublicSettings,
  getAdminSettings,
  updateAdminSettings,
  resetAdminSettings,
} from "../controllers/settingsController.js";

const router = express.Router();

router.get("/public", getPublicSettings);
router.get("/admin", getAdminSettings);
router.put("/admin", updateAdminSettings);
router.post("/admin/reset", resetAdminSettings);

export default router;
