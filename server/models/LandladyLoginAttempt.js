const mongoose = require("mongoose");

// ── Entity 8: LandladyLoginAttempt ───────────────────────────────────────────
const landladyLoginAttemptSchema = new mongoose.Schema(
  {
    // Nullable: attempt may come from an unknown identifier
    landladyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Landlady",
      default: null,
      index: true,
    },
    identifierUsed: {
      type: String,
      trim: true,
      default: null,
    },
    ipAddress: {
      type: String,
      trim: true,
      default: null,
    },
    recaptchaPassed: {
      type: Boolean,
      default: null,
    },
    isSuccessful: {
      type: Boolean,
      required: true,
    },
    failureReason: {
      type: String,
      default: null,
    },
    attemptedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = mongoose.model(
  "LandladyLoginAttempt",
  landladyLoginAttemptSchema
);
