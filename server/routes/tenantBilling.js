const express = require("express");
const router = express.Router();
const authTenant = require("../middleware/authTenant");
const tenantBillingController = require("../controllers/tenantBillingController");

// ─────────────────────────────────────────────────────────────────────────────
// T-010 | GET /api/tenant/billing
// View current rent, utility charges, grace period status, and dynamic penalty
// Penalty is calculated on every request, never stored.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/", authTenant, tenantBillingController.getBilling);

// ── GET /api/tenant/billing/google-sync-url ──────────────────────────────────
// Generates a direct Google Calendar web event URL for the tenant's current bill
// so the tenant can add their rent due date to their personal Google Calendar with 1-click.
router.get("/google-sync-url", authTenant, tenantBillingController.getGoogleSyncUrl);

module.exports = router;
