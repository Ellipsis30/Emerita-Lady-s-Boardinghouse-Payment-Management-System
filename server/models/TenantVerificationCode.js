const mongoose = require("mongoose");

// ── Entity 2: TenantVerificationCode ────────────────────────────────────────
// Stores OTP / reset codes for tenant auth flows.
const tenantVerificationCodeSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["login", "password_reset"],
      required: true,
    },
    // NOTE: Store hashed code only — never plain text OTP.
    codeHash: {
      type: String,
      required: true,
    },
    channel: {
      type: String,
      enum: ["email", "sms"],
      default: "email",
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
    timestamps: true, // createdAt, updatedAt
  }
);

module.exports = mongoose.model(
  "TenantVerificationCode",
  tenantVerificationCodeSchema
);
