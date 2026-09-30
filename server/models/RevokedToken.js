const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────────────────────
// RevokedToken
// Stores JWT tokens that have been explicitly invalidated (e.g. via logout).
// The TTL index on `expiresAt` lets MongoDB automatically delete documents once
// the token's own expiry has passed, keeping the collection lean.
// ─────────────────────────────────────────────────────────────────────────────
const revokedTokenSchema = new mongoose.Schema({
  // The raw JWT string that was revoked
  token: {
    type: String,
    required: true,
    unique: true,
  },

  // Mirror the token's own exp claim so MongoDB can auto-purge the document
  // after the token would have expired anyway (TTL index below).
  expiresAt: {
    type: Date,
    required: true,
  },
});

// TTL index: MongoDB will automatically remove a document once `expiresAt` is
// in the past. This keeps the revocation list from growing indefinitely.
revokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("RevokedToken", revokedTokenSchema);
