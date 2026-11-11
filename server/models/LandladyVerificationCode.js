const mongoose = require("mongoose");

// ── Entity 6: LandladyVerificationCode ──────────────────────────────────────
const landladyVerificationCodeSchema = new mongoose.Schema(
  {
    landladyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Landlady",
      required: true,
      index: true,
    },
    // NOTE: Store hashed code only — never plain text OTP.
    codeHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    isUsed: {
      type: Boolean,
      default: false,
    },
    attemptCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "LandladyVerificationCode",
  landladyVerificationCodeSchema
);
