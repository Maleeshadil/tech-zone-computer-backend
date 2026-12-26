
import locationService from "../services/locationService.js";

const getProvinces = async (req, res, next) => {
  try {
    const provinces = await locationService.getProvinces();

    res.status(200).json({
      success: true,
      message: "Provinces retrieved successfully.",
      data: provinces,
    });
  } catch (error) {
    next(error);
  }
};

const getDistricts = async (req, res, next) => {
  try {
    const { provinceId } = req.query;

    if (!provinceId) {
      return res.status(400).json({
        success: false,
        message: "Province ID is required.",
      });
    }

    const districts = await locationService.getDistricts(
      provinceId
    );

    res.status(200).json({
      success: true,
      message: "Districts retrieved successfully.",
      data: districts,
    });
  } catch (error) {
    next(error);
  }
};

const getCities = async (req, res, next) => {
  try {
    const { districtId } = req.query;

    if (!districtId) {
      return res.status(400).json({
        success: false,
        message: "District ID is required.",
      });
    }

    const cities = await locationService.getCities(
      districtId
    );

    res.status(200).json({
      success: true,
      message: "Cities retrieved successfully.",
      data: cities,
    });
  } catch (error) {
    next(error);
  }
};

export default {
  getProvinces,
  getDistricts,
  getCities,
};
