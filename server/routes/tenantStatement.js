const express = require("express");
const router = express.Router();
const Billing = require("../models/Billing");
const authTenant = require("../middleware/authTenant");

// Same penalty logic as T-010 (tenantBilling.js): calculated every time, never stored
function calcPenalty(bill, now = new Date()) {
  const graceEnd = new Date(bill.dueDate);
  graceEnd.setDate(graceEnd.getDate() + bill.gracePeriodDays);
  const isPastGrace = now > graceEnd;
  const daysLate = isPastGrace
    ? Math.ceil((now - graceEnd) / (1000 * 60 * 60 * 24))
    : 0;
  return { isPastGrace, daysLate, penalty: daysLate * bill.penaltyPerDay };
}

// GET /api/tenant/statement
router.get("/", authTenant, async (req, res) => {
  try {
    const bill = await Billing.findOne({
      tenant: req.tenant.id,
      status: { $in: ["unpaid", "overdue"] },
    }).sort({ dueDate: -1 });

    if (!bill) {
      return res.status(404).json({ message: "No current billing statement found." });
    }

    const { isPastGrace, daysLate, penalty } = calcPenalty(bill);

    const utilities = bill.utilityCharges.map((u) => ({ label: u.label, amount: u.amount }));
    const applianceFees = (bill.applianceFees || []).map((a) => ({ name: a.name, amount: a.amount }));

    const utilitiesTotal = utilities.reduce((s, u) => s + u.amount, 0);
    const applianceTotal = applianceFees.reduce((s, a) => s + a.amount, 0);
    const totalDue = bill.rentAmount + utilitiesTotal + applianceTotal + penalty;

    return res.status(200).json({
      billingMonth: bill.billingMonth,
      dueDate: bill.dueDate,
      status: bill.status,
      lines: {
        rent: bill.rentAmount,
        utilities,
        applianceFees,
        penalty: {
          amount: penalty,
          daysLate,
          penaltyPerDay: bill.penaltyPerDay,
          graceStatus: isPastGrace ? "past grace period" : "within grace period",
        },
      },
      subtotals: { utilitiesTotal, applianceTotal },
      totalDue,
    });
  } catch (err) {
    console.error("[STATEMENT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;