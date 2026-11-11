const mongoose = require("mongoose");

const tenantSchema = new mongoose.Schema(
  {
    // ── Identity ─────────────────────────────────────────────────────────────
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: null,
    },
    // NOTE: Always store hashed password — never plain text.
    // Hashing is done explicitly in the route (tenantAuth.js).
    password: {
      type: String,
      required: [true, "Password is required"],
    },

    // ── External API: Google Sign-In ──────────────────────────────────────────
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    avatar: {
      type: String,
      default: null,
    },

    // ── OTP fields (used during login Step 2 — T-003) ────────────────────────
    otp: {
      type: String,
      default: null, // cleared after successful verification
    },
    otpExpires: {
      type: Date,
      default: null, // cleared after successful verification
    },
    // --- Password Reset fields (used during T-005 / T-006) ---
    resetTokenHash: {
      type: String,
      default: null,
    },
    resetTokenExpires: {
      type: Date,
      default: null,
    },

    // ── Record status (L-017) ────────────────────────────────────────────────
    isActive: {
      type: Boolean,
      default: true,
    },
    deactivatedAt: {
      type: Date,
      default: null,
    },
    deactivationReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt automatically
  }
);

module.exports = mongoose.model("Tenant", tenantSchema);