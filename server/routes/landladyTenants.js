const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const { listTenants, getBillingStatus } = require("../controllers/landladyTenantsController");

router.get("/", authLandlady, listTenants);

module.exports = router;
module.exports.getBillingStatus = getBillingStatus;
