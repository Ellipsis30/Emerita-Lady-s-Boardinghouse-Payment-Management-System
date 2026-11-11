const mongoose = require("mongoose");

// ── Entity 7: LandladySession ─────────────────────────────────────────────────
const landladySessionSchema = new mongoose.Schema(
  {
    landladyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Landlady",
      required: true,
      index: true,
    },
    token: {
      type: String,
      required: true,
    },
    ipAddress: {
      type: String,
      trim: true,
      default: null,
    },
    deviceInfo: {
      type: String,
      trim: true,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    loggedOutAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("LandladySession", landladySessionSchema);
