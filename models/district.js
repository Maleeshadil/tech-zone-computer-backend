
import mongoose from "mongoose";

const districtSchema = new mongoose.Schema(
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
    provinceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Province",
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model("District", districtSchema);
