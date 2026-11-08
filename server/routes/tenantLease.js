const express = require("express");
const authTenant = require("../middleware/authTenant");
const tenantLeaseController = require("../controllers/tenantLeaseController");

const router = express.Router();

router.get("/", authTenant, tenantLeaseController.getLease);

module.exports = router;
