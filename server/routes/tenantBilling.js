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

module.exports = router;
