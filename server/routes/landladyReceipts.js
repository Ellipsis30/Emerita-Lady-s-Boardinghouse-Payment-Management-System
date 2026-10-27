// server/routes/landladyReceipts.js

const express = require("express");
const router = express.Router();

const Payment = require("../models/Payment");
const authLandlady = require("../middleware/authLandlady");

router.use(authLandlady);

// GET: Retrieve receipt details for an approved payment.
router.get("/:paymentId", async (req, res) => {
  try {
    // TODO 1: Find the payment using paymentId.
    // TODO 2: Return 404 if it does not exist.
    // TODO 3: Confirm the payment is approved.
    // TODO 4: Load the tenant, unit, and landlady details.
    // TODO 5: Return receipt details using the existing schemas.

    return res.status(501).json({
      message: "Receipt details are not implemented yet.",
    });
  } catch (error) {
    console.error("Receipt retrieval error:", error);

    return res.status(500).json({
      message: "Unable to load the receipt.",
    });
  }
});

module.exports = router;