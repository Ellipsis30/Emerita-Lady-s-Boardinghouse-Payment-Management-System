const express = require("express");
const authTenant = require("../middleware/authTenant");
const tenantStatementController = require("../controllers/tenantStatementController");

const router = express.Router();

router.get("/", authTenant, tenantStatementController.getStatement);
router.post("/report", authTenant, tenantStatementController.reportBill);

module.exports = router;
