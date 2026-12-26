
import mongoose from "mongoose";

const provinceSchema = new mongoose.Schema(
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
  },
  { timestamps: true }
);

provinceSchema.index({ "name.en": 1 });

export default mongoose.model("Province", provinceSchema);
