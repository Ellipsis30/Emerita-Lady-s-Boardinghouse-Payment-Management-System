const express = require("express");
const authTenant = require("../middleware/authTenant");
const exportRateLimit = require("../middleware/exportRateLimit");
const tenantStatementController = require("../controllers/tenantStatementController");

const router = express.Router();

router.get("/", authTenant, tenantStatementController.getStatement);
router.post("/report", authTenant, tenantStatementController.reportBill);
router.get(
  "/export/pdf",
  authTenant,
  exportRateLimit("statement.pdf"),
  tenantStatementController.exportStatementPdf
);

module.exports = router;
