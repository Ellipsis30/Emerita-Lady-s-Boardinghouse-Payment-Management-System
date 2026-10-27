// server/routes/landladyTransactions.js

const express = require("express");
const router = express.Router();

const Payment = require("../models/Payment");
const authLandlady = require("../middleware/authLandlady");

router.use(authLandlady);

// GET: List transactions with filters and pagination.
router.get("/", async (req, res) => {
  try {
    const {
      tenantId,
      month,
      type,
      method,
      page = 1,
      limit = 10,
    } = req.query;

    // TODO 1: Validate page, limit, month, and filter values.
    // TODO 2: Build database filters for approved payments.
    // TODO 3: Include reservation deposits and their lock status.
    // TODO 4: Calculate the total of all matching records.
    // TODO 5: Fetch the requested page, newest first.
    // TODO 6: Return records, total amount, and pagination metadata.

    return res.status(501).json({
      message: "Transaction overview is not implemented yet.",
    });
  } catch (error) {
    console.error("Transaction overview error:", error);

    return res.status(500).json({
      message: "Unable to load transactions.",
    });
  }
});

module.exports = router;