const express = require("express");
const featureFlag = require("../middleware/featureFlag");
const tenantQrPaymentController = require("../controllers/tenantQrPaymentController");

const router = express.Router();

// FEATURE FLAG: blocks the tenant-facing QR settings when toggled OFF
router.use(featureFlag("qr_payment"));

// GET /api/tenant/payment/qr/landlady-settings
// Returns the landlady's uploaded GCash & Maya QR codes for the tenant to scan.
router.get("/landlady-settings", tenantQrPaymentController.getLandladySettings);

module.exports = router;
