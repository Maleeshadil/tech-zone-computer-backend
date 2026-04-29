import mongoose from "mongoose";
const tokenSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  refreshToken: [
    {
      token: String,
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
});

const token = mongoose.model("token", tokenSchema);

export default token;
