
import mongoose from "mongoose";

import Province from "../models/province.js";
import District from "../models/district.js";
import City from "../models/city.js";

const getProvinces = async () => {
  return Province.find()
    .select("_id name")
    .sort({ "name.en": 1 })
    .lean();
};

const getDistricts = async (provinceId) => {
  if (!mongoose.Types.ObjectId.isValid(provinceId)) {
    throw new Error("Invalid province ID.");
  }

  return District.find({ provinceId })
    .select("_id name provinceId")
    .sort({ "name.en": 1 })
    .lean();
};

const getCities = async (districtId) => {
  if (!mongoose.Types.ObjectId.isValid(districtId)) {
    throw new Error("Invalid district ID.");
  }

  return City.find({ districtId })
    .select("_id name subName districtId postalCode")
    .sort({ "name.en": 1 })
    .lean();
};

export default {
  getProvinces,
  getDistricts,
  getCities,
};
