const mongoose = require("mongoose");

// ── Entity 4: TenantLoginAttempt ─────────────────────────────────────────────
// Audit log for every tenant login attempt (success or failure).
const tenantLoginAttemptSchema = new mongoose.Schema(
  {
    // Nullable: attempt may come from an unknown identifier
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      default: null,
      index: true,
    },
    identifierUsed: {
      type: String,
      trim: true,
      default: null, // email or phone typed by the user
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
    timestamps: false, // attemptedAt is the canonical timestamp
  }
);

module.exports = mongoose.model("TenantLoginAttempt", tenantLoginAttemptSchema);
