const express = require("express");
const router = express.Router();
const Payment = require("../models/Payment");
const authTenant = require("../middleware/authTenant");

// GET /api/tenant/receipts  -> last 5 approved payments, newest first
router.get("/", authTenant, async (req, res) => {
  try {
    const receipts = await Payment.find({
      tenant: req.tenant.id,
      status: "approved",
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("billing", "billingMonth dueDate");

    return res.status(200).json({ receipts });
  } catch (err) {
    console.error("[RECEIPTS ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;