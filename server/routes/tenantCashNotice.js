const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const authTenant = require("../middleware/authTenant");

// POST /api/tenant/cash-notice
// Body: { amount, billingId? }  (billingId defaults to the current unpaid bill)
router.post("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { billingId } = req.body;
    const amount = Number(req.body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: "Enter a valid cash amount." });
    }

    let bill;
    if (billingId) {
      if (!mongoose.isValidObjectId(billingId)) {
        return res.status(400).json({ message: "Invalid billing ID." });
      }
      bill = await Billing.findOne({ _id: billingId, tenant: tenantId });
    } else {
      bill = await Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: -1 });
    }

    if (!bill) {
      return res.status(404).json({ message: "No pending bill found." });
    }
    if (bill.status === "paid") {
      return res.status(400).json({ message: "This bill is already paid." });
    }

    // Prevent duplicate notices while one is still waiting for approval
    const existing = await Payment.findOne({
      tenant: tenantId,
      billing: bill._id,
      method: "cash",
      status: "pending",
    });
    if (existing) {
      return res.status(409).json({
        message: "You already have a cash notice waiting for the landlady's approval.",
      });
    }

    const payment = await Payment.create({
      tenant: tenantId,
      billing: bill._id,
      amount,
      type: "rent",
      method: "cash",
      status: "pending",
    });

    return res.status(201).json({
      message: "Cash payment notice sent. Please wait for the landlady's approval.",
      payment,
    });
  } catch (err) {
    console.error("[CASH NOTICE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;