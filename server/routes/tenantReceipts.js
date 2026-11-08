const express = require("express");
const authTenant = require("../middleware/authTenant");
const tenantReceiptsController = require("../controllers/tenantReceiptsController");

const router = express.Router();

router.get("/", authTenant, tenantReceiptsController.getReceipts);

module.exports = router;
