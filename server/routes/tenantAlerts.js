const express = require("express");
const authTenant = require("../middleware/authTenant");
const tenantAlertsController = require("../controllers/tenantAlertsController");

const router = express.Router();

router.get("/due-date", authTenant, tenantAlertsController.getDueDateAlert);

module.exports = router;
