const express = require("express");
const authTenant = require("../middleware/authTenant");
const featureFlag = require("../middleware/featureFlag");
const tenantReceiptHistoryController = require("../controllers/tenantReceiptHistoryController");

const router = express.Router();

// ── FEATURE FLAG: blocks receipt history viewing when toggled OFF ──
router.use(featureFlag("receipt_history"));

router.get("/", authTenant, tenantReceiptHistoryController.listReceipts);
router.get("/recent", authTenant, tenantReceiptHistoryController.recentReceipts);
router.get("/:paymentId", authTenant, tenantReceiptHistoryController.getReceipt);

module.exports = router;
