const mongoose = require("mongoose");


// ── Entity 5: Landlady ───────────────────────────────────────────────────────


const landladySchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
 
      unique: true,
      lowercase: true,
      trim: true,
    },
    // NOTE: Always store hashed password — never plain text.
    passwordHash: {
      type: String,
      required: [true, "Password is required"],
    },

     resetCodeHash: {
      type: String,
      default: null,
    },
    resetCodeExpires: {
      type: Date,
      default: null,
    },

    accountStatus: {
      type: String,
      enum: ["active", "inactive", "locked"],
      default: "active",
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
  }
);

module.exports = mongoose.model("Landlady", landladySchema, "landlady");
