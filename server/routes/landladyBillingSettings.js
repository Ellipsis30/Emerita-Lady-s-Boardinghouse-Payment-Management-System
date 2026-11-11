const express = require("express");
const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const authLandlady = require("../middleware/authLandlady");

const router = express.Router();

function parseNonNegativeNumber(value, fieldName) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0
  ) {
    return `${fieldName} must be a non-negative whole number.`;
  }
  return null;
}

router.get("/billing/:billingId/settings", authLandlady, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.billingId)) {
      return res.status(400).json({ message: "Invalid billing ID." });
    }

    const bill = await Billing.findById(req.params.billingId)
      .populate("tenant", "firstName lastName email")
      .lean();

    if (!bill) {
      return res.status(404).json({ message: "Billing record not found." });
    }

    return res.json({
      bill: {
        id: bill._id,
        tenant: bill.tenant,
        billingMonth: bill.billingMonth,
        dueDate: bill.dueDate,
        gracePeriodDays: bill.gracePeriodDays || 0,
        penaltyPerDay: bill.penaltyPerDay || 0,
        cutOffDate: bill.cutOffDate,
        status: bill.status,
        reviewStatus: bill.reviewStatus,
      },
      reminderPolicy: {
        startsDaysBeforeDue: 10,
        frequency: "daily",
        sendTime: "09:00",
        timeZone: "Asia/Manila",
        stopsAtCutOffDate: true,
        billsWithoutCutOffContinueUntilPaid: true,
      },
    });
  } catch (err) {
    console.error("[BILLING SETTINGS GET ERROR]", err);
    return res.status(500).json({ message: "Server error loading billing settings." });
  }
});

router.patch("/billing/:billingId/settings", authLandlady, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.billingId)) {
      return res.status(400).json({ message: "Invalid billing ID." });
    }

    const { gracePeriodDays, penaltyPerDay, cutOffDate } = req.body;
    const graceError = parseNonNegativeNumber(gracePeriodDays, "Grace period");
    if (graceError) return res.status(400).json({ message: graceError });

    const penaltyError = parseNonNegativeNumber(penaltyPerDay, "Penalty per day");
    if (penaltyError) return res.status(400).json({ message: penaltyError });

    if (cutOffDate !== null && (typeof cutOffDate !== "string" || Number.isNaN(Date.parse(cutOffDate)))) {
      return res.status(400).json({ message: "Cut-off date must be a valid date or null." });
    }

    const bill = await Billing.findById(req.params.billingId);
    if (!bill) return res.status(404).json({ message: "Billing record not found." });

    if (bill.reviewStatus === "sent") {
      return res.status(409).json({
        message: "This bill was already sent and its billing settings can no longer be edited.",
      });
    }

    bill.gracePeriodDays = gracePeriodDays;
    bill.penaltyPerDay = penaltyPerDay;
    bill.cutOffDate = cutOffDate === null ? null : new Date(cutOffDate);
    await bill.save();

    return res.json({
      message: "Billing settings updated.",
      settings: {
        gracePeriodDays: bill.gracePeriodDays,
        penaltyPerDay: bill.penaltyPerDay,
        cutOffDate: bill.cutOffDate,
      },
    });
  } catch (err) {
    console.error("[BILLING SETTINGS UPDATE ERROR]", err);
    return res.status(500).json({ message: "Server error updating billing settings." });
  }
});

module.exports = router;
