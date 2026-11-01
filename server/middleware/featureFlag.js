// ============================================================
// server/middleware/featureFlag.js
// ── FEATURE FLAG MIDDLEWARE ───────────────────────────────────
//
// Usage in any route file:
//
//   const featureFlag = require("../middleware/featureFlag");
//
//   // Protect a single route:
//   router.post("/", authTenant, featureFlag("qr_payment"), async (req, res) => { ... });
//
//   // Protect all routes in a file (put it before your routes):
//   router.use(featureFlag("cash_notice"));
//
// When the flag is OFF, all requests return:
//   HTTP 503  { "message": "This feature is currently disabled by the admin." }
// ============================================================

const { isEnabled } = require("../config/featureFlags");

// ─────────────────────────────────────────────────────────────
// featureFlag(flagName)
//   Returns an Express middleware function.
//   If the flag is disabled, the request is blocked immediately.
// ─────────────────────────────────────────────────────────────
function featureFlag(flagName) {
  return function (req, res, next) {
    if (!isEnabled(flagName)) {
      // Feature is turned OFF — block request with a clear message
      return res.status(503).json({
        disabled: true,
        feature: flagName,
        message: "This feature is currently disabled by the admin. Please check back later.",
      });
    }
    // Feature is ON — continue to the actual route handler
    next();
  };
}

module.exports = featureFlag;
