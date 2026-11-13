const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const { listApplianceBills } = require("../controllers/landladyApplianceFeesController");

// GET /api/landlady/billing
// Lists bills available in Tenant Bills.
router.get("/billing", authLandlady, listApplianceBills);

module.exports = router;
