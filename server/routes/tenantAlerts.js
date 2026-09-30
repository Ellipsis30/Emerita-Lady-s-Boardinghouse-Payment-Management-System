const express = require("express");
const authTenant = require("../middleware/authTenant");
const Billing = require("../models/Billing");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// T-009 | GET /api/tenant/alerts/due-date
// Returns a due-date alert payload for the authenticated tenant.
//
// Response shape:
//   { show: boolean, daysLeft: number|null, dueDate: string|null, amountDue: number|null }
//
// Rules:
//   - Looks for the *latest* billing record with status "unpaid" or "overdue".
//   - `show` = true when the unpaid due date is within 3 days (including today
//     and days past due — negative daysLeft).
//   - `amountDue` = rentAmount + sum(utilityCharges)
// ─────────────────────────────────────────────────────────────────────────────
router.get("/due-date", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    // Find the most recent unpaid/overdue billing record for this tenant
    const billing = await Billing.findOne({
      tenant: tenantId,
      status: { $in: ["unpaid", "overdue"] },
    }).sort({ dueDate: 1 }); // earliest due date first (most urgent)

    // No outstanding bill → no alert
    if (!billing) {
      return res.status(200).json({
        show: false,
        daysLeft: null,
        dueDate: null,
        amountDue: null,
      });
    }

    // Calculate days remaining until the due date
    const now = new Date();
    // Strip time components so comparison is date-only
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dueMidnight = new Date(
      billing.dueDate.getFullYear(),
      billing.dueDate.getMonth(),
      billing.dueDate.getDate()
    );

    const msPerDay = 1000 * 60 * 60 * 24;
    const daysLeft = Math.round((dueMidnight - todayMidnight) / msPerDay);

    // Show the alert only when the due date is within 3 days
    // (includes today = 0, and overdue = negative daysLeft)
    const show = daysLeft <= 3;

    // Total amount due = rent + all utility charges
    const utilityTotal = (billing.utilityCharges || []).reduce(
      (sum, item) => sum + (item.amount || 0),
      0
    );
    const amountDue = billing.rentAmount + utilityTotal;

    return res.status(200).json({
      show,
      daysLeft,
      dueDate: billing.dueDate.toISOString().split("T")[0], // "YYYY-MM-DD"
      amountDue,
    });
  } catch (err) {
    console.error("[DUE DATE ALERT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;
