const express = require("express");
const router = express.Router();
const authTenant = require("../middleware/authTenant");
const tenantCashNoticeController = require("../controllers/tenantCashNoticeController");

// ── FEATURE FLAG: blocks all cash notice routes when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");
router.use(featureFlag("cash_notice"));

// POST /api/tenant/cash-notice
// Body: { amount?, remarks?, billingId? }
router.post("/", authTenant, tenantCashNoticeController.createCashNotice);

module.exports = router;
