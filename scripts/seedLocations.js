
import mongoose from "mongoose";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { readFile } from "fs/promises";

import Province from "../models/province.js";
import District from "../models/district.js";
import City from "../models/city.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dataPath = join(__dirname, "../data/locations");

const readJSON = async (filename) => {
  const file = await readFile(
    join(dataPath, filename),
    "utf-8"
  );

  return JSON.parse(file);
};

const cleanValue = (value) => {
  if (!value || value === "NULL") return "";
  return String(value).trim();
};

const parseCoordinate = (value) => {
  const number = Number(value);
  return value && Number.isFinite(number) ? number : null;
};

const chunkArray = (array, size = 500) => {
  const chunks = [];

  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }

  return chunks;
};

const bulkUpsert = async (Model, documents) => {
  for (const chunk of chunkArray(documents)) {
    const operations = chunk.map((doc) => ({
      updateOne: {
        filter: { sourceId: doc.sourceId },
        update: { $set: doc },
        upsert: true,
      },
    }));

    await Model.bulkWrite(operations, { ordered: true });
  }
};

const seedLocations = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected.");

    const [provinces, districts, cities] = await Promise.all([
      readJSON("provinces.json"),
      readJSON("districts.json"),
      readJSON("cities.json"),
    ]);

    // 1. Seed Provinces
    const provinceDocuments = provinces.map((item) => ({
      sourceId: String(item.id),
      name: {
        en: item.name_en,
        si: item.name_si,
        ta: item.name_ta,
      },
    }));

    await bulkUpsert(Province, provinceDocuments);

    const savedProvinces = await Province.find().lean();

    const provinceMap = new Map(
      savedProvinces.map((item) => [
        item.sourceId,
        item._id,
      ])
    );

    console.log("Provinces seeded:", savedProvinces.length);

    // 2. Seed Districts
    const districtDocuments = districts.map((item) => {
      const provinceId = provinceMap.get(
        String(item.province_id)
      );

      if (!provinceId) {
        throw new Error(
          `Province not found: ${item.province_id}`
        );
      }

      return {
        sourceId: String(item.id),
        name: {
          en: item.name_en,
          si: item.name_si,
          ta: item.name_ta,
        },
        provinceId,
      };
    });

    await bulkUpsert(District, districtDocuments);

    const savedDistricts = await District.find().lean();

    const districtMap = new Map(
      savedDistricts.map((item) => [
        item.sourceId,
        item._id,
      ])
    );

    console.log("Districts seeded:", savedDistricts.length);

    // 3. Seed Cities
    const cityDocuments = cities.map((item) => {
      const districtId = districtMap.get(
        String(item.district_id)
      );

      if (!districtId) {
        throw new Error(
          `District not found: ${item.district_id}`
        );
      }

      return {
        sourceId: String(item.id),

        name: {
          en: item.name_en,
          si: item.name_si,
          ta: item.name_ta,
        },

        subName: {
          en: cleanValue(item.sub_name_en),
          si: cleanValue(item.sub_name_si),
          ta: cleanValue(item.sub_name_ta),
        },

        districtId,

        postalCode: cleanValue(item.postcode),

        latitude: parseCoordinate(item.latitude),
        longitude: parseCoordinate(item.longitude),
      };
    });

    await bulkUpsert(City, cityDocuments);

    const [provinceCount, districtCount, cityCount] =
      await Promise.all([
        Province.countDocuments(),
        District.countDocuments(),
        City.countDocuments(),
      ]);

    console.log("\nLocation seeding completed!");
    console.log({
      provinces: provinceCount,
      districts: districtCount,
      cities: cityCount,
    });

  } catch (error) {
    console.error("Location seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

seedLocations();
