const mongoose = require("mongoose");

const landladySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String, // stored as a bcrypt HASH, never plain text
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Landlady", landladySchema);