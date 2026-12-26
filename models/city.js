
import mongoose from "mongoose";

const citySchema = new mongoose.Schema(
  {
    sourceId: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      en: { type: String, required: true },
      si: { type: String, default: "" },
      ta: { type: String, default: "" },
    },
    subName: {
      en: { type: String, default: "" },
      si: { type: String, default: "" },
      ta: { type: String, default: "" },
    },
    districtId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "District",
      required: true,
      index: true,
    },
    postalCode: {
      type: String,
      default: "",
    },
    latitude: {
      type: Number,
      default: null,
    },
    longitude: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model("City", citySchema);
