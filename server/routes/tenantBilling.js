const express = require("express");
const router = express.Router();
const Billing = require("../models/Billing");
const authTenant = require("../middleware/authTenant");

// ─────────────────────────────────────────────────────────────────────────────
// T-010 | GET /api/tenant/billing
// View current rent, utility charges, grace period status, and dynamic penalty
// Penalty is calculated on every request, never stored.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    // Get the tenant's current unpaid/overdue bill
    const bill = await Billing.findOne({
      tenant: tenantId,
      status: { $in: ["unpaid", "overdue"] },
    }).sort({ dueDate: -1 });

    if (!bill) {
      return res.status(404).json({ message: "No pending billing found." });
    }

    const now = new Date();
    const graceEndDate = new Date(bill.dueDate);
    graceEndDate.setDate(graceEndDate.getDate() + bill.gracePeriodDays);

    const isPastGrace = now > graceEndDate;
    const daysLate = isPastGrace
      ? Math.ceil((now - graceEndDate) / (1000 * 60 * 60 * 24))
      : 0;
    const penalty = daysLate * bill.penaltyPerDay;

    const utilitiesTotal = bill.utilityCharges.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const totalDue = bill.rentAmount + utilitiesTotal + penalty;

    return res.status(200).json({
      billingMonth: bill.billingMonth,
      rentAmount: bill.rentAmount,
      utilityCharges: bill.utilityCharges,
      utilitiesTotal,
      dueDate: bill.dueDate,
      gracePeriodDays: bill.gracePeriodDays,
      graceStatus: isPastGrace ? "past grace period" : "within grace period",
      daysLate,
      penaltyPerDay: bill.penaltyPerDay,
      penalty,
      cutOffDate: bill.cutOffDate,
      status: bill.status,
      totalDue,
    });
  } catch (err) {
    console.error("[TENANT BILLING VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;