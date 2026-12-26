
import express from "express";
import locationController from "../controllers/locationController.js";

const router = express.Router();

router.get("/provinces", locationController.getProvinces);

router.get("/districts", locationController.getDistricts);

router.get("/cities", locationController.getCities);

export default router;
