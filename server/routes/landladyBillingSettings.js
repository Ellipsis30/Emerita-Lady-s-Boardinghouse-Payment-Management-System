const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const {
  getBillingSettings,
  updateBillingSettings,
} = require("../controllers/landladyBillingSettingsController");

const router = express.Router();

router.get("/billing/:billingId/settings", authLandlady, getBillingSettings);

router.patch("/billing/:billingId/settings", authLandlady, updateBillingSettings);

module.exports = router;
