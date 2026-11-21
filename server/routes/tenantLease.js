const express = require("express");
const authTenant = require("../middleware/authTenant");
const exportRateLimit = require("../middleware/exportRateLimit");
const tenantLeaseController = require("../controllers/tenantLeaseController");

const router = express.Router();

router.get("/", authTenant, tenantLeaseController.getLease);
router.get(
  "/export/pdf",
  authTenant,
  exportRateLimit("lease.pdf"),
  tenantLeaseController.exportLeasePdf
);

module.exports = router;
