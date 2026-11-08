const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const {
  listApplianceBills,
  updateApplianceFees,
} = require("../controllers/landladyApplianceFeesController");

// PATCH /api/landlady/billing/:billingId/appliance-fees
// GET /api/landlady/billing
// Lists bills available for appliance-fee management.
router.get("/billing", authLandlady, listApplianceBills);


// Replaces the fee list, so one call covers add, edit, and remove.
router.patch(
  "/billing/:billingId/appliance-fees",
  authLandlady,
  updateApplianceFees
);

module.exports = router;
