const mongoose = require("mongoose");

// ── Entity 3: TenantSession ──────────────────────────────────────────────────
// Tracks active login sessions for tenants (JWT or opaque token).
const tenantSessionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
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
    timestamps: true, // createdAt, updatedAt
  }
);

module.exports = mongoose.model("TenantSession", tenantSessionSchema);
