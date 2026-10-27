// server/routes/landladyManualPayment.js

const express = require("express");
const router = express.Router();

// Import the existing models using their actual paths.
const Payment = require("../models/Payment");
const Billing = require("../models/Billing");

// Import the existing landlady authentication middleware.
// Adjust this path to match your project.
const authLandlady = require("../middleware/authLandlady");

// Protect every endpoint in this router.
router.use(authLandlady);

// POST: Record a payment received by the landlady.
router.post("/", async (req, res) => {
  try {
    const {
      tenantId,
      billingId,
      amount,
      method,
      referenceNumber,
      dateReceived,
    } = req.body;

    // TODO 1: Validate required fields and payment method.
    // TODO 2: Find the bill and confirm it belongs to tenantId.
    // TODO 3: Calculate the remaining balance from the database.
    // TODO 4: Reject amounts <= 0 and amounts above the balance.
    // TODO 5: For bank transfers, require a unique reference number.
    // TODO 6: Save the payment as approved immediately.
    // TODO 7: Update the bill's paid amount and status.
    // TODO 8: Save both changes in a database transaction.
    // TODO 9: Return the created payment and updated bill.

    return res.status(501).json({
      message: "Manual payment processing is not implemented yet.",
    });
  } catch (error) {
    console.error("Manual payment error:", error);

    return res.status(500).json({
      message: "Unable to record the payment. Please try again.",
    });
  }
});

module.exports = router;