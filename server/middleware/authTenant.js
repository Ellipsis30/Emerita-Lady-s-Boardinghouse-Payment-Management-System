const jwt = require("jsonwebtoken");
const RevokedToken = require("../models/RevokedToken");

// ─────────────────────────────────────────────────────────────────────────────
// authTenant middleware
// Protects tenant-only routes by:
//   1. Extracting the Bearer token from the Authorization header.
//   2. Verifying the JWT signature and expiry.
//   3. Rejecting tokens that have been explicitly revoked (logout).
//   4. Attaching the decoded payload to req.tenant for downstream handlers.
// ─────────────────────────────────────────────────────────────────────────────
async function authTenant(req, res, next) {
  try {
    // ── 1. Extract token ────────────────────────────────────────────────────
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authorization token is required." });
    }

    const token = authHeader.split(" ")[1];

    // ── 2. Verify signature & expiry ────────────────────────────────────────
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({ message: "Session has expired. Please log in again." });
      }
      return res.status(401).json({ message: "Invalid token. Please log in again." });
    }

    // ── 3. Check revocation list ────────────────────────────────────────────
    const isRevoked = await RevokedToken.findOne({ token });
    if (isRevoked) {
      return res.status(401).json({ message: "Token has been revoked. Please log in again." });
    }

    // ── 4. Attach tenant payload & continue ─────────────────────────────────
    req.tenant = decoded; // { id, email, iat, exp }
    next();
  } catch (err) {
    console.error("[AUTH TENANT ERROR]", err);
    return res.status(500).json({ message: "Server error during authentication." });
  }
}

module.exports = authTenant;
