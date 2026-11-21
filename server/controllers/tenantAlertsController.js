const Billing = require("../models/Billing");

// ─────────────────────────────────────────────────────────────────────────────
// T-009 | GET /api/tenant/alerts/due-date
// Returns a due-date alert payload for the authenticated tenant.
//
// Response shape:
//   {
//     show: boolean,
//     isPaid: boolean,
//     urgency: 'overdue' | 'critical' | 'approaching' | 'upcoming' | 'normal' | null,
//     status: 'overdue' | 'due-today' | 'upcoming' | 'paid' | 'none',
//     daysLeft: number|null,
//     dueDate: string|null,
//     amountDue: number|null,
//     billingMonth: string|null
//   }
//
// Rules:
//   - Disappears once the bill is paid (if latest bill is paid, show = false, isPaid = true).
//   - If unpaid bill exists:
//       * overdue: daysLeft < 0
//       * critical: daysLeft === 0
//       * approaching: 1 <= daysLeft <= 3
//       * normal: daysLeft > 3
//   - Shows days left and amount due.
// ─────────────────────────────────────────────────────────────────────────────
exports.getDueDateAlert = async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    // Check the most recent billing record for this tenant overall
    const latestBill = await Billing.findOne({ tenant: tenantId }).sort({ dueDate: -1 });

    // If there is no bill at all, or if the latest bill is paid and no unpaid bills exist
    const unpaidBill = await Billing.findOne({
      tenant: tenantId,
      status: { $in: ["unpaid", "overdue"] },
    }).sort({ dueDate: 1 }); // Earliest due first

    if (!unpaidBill) {
      if (latestBill && latestBill.status === "paid") {
        return res.status(200).json({
          show: false,
          isPaid: true,
          urgency: null,
          status: "paid",
          daysLeft: null,
          dueDate: null,
          lastDueDate: latestBill.dueDate,
          amountDue: 0,
          billingMonth: latestBill.billingMonth,
        });
      }
      return res.status(200).json({
        show: false,
        isPaid: false,
        urgency: null,
        status: "none",
        daysLeft: null,
        dueDate: null,
        lastDueDate: latestBill ? latestBill.dueDate : null,
        amountDue: 0,
        billingMonth: latestBill ? latestBill.billingMonth : null,
      });
    }

    // Unpaid bill is present
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dueMidnight = new Date(
      unpaidBill.dueDate.getFullYear(),
      unpaidBill.dueDate.getMonth(),
      unpaidBill.dueDate.getDate()
    );

    const msPerDay = 1000 * 60 * 60 * 24;
    const daysLeft = Math.round((dueMidnight - todayMidnight) / msPerDay);

    // Urgency categorization
    let urgency = "normal";
    if (daysLeft < 0) {
      urgency = "overdue";
    } else if (daysLeft === 0) {
      urgency = "critical";
    } else if (daysLeft <= 3) {
      urgency = "approaching";
    } else if (daysLeft <= 7) {
      urgency = "upcoming";
    }

    // Total amount due = rent + appliance fees + utility charges (mirrors billing statement)
    const utilityTotal = (unpaidBill.utilityCharges || []).reduce(
      (sum, item) => sum + (item.amount || 0),
      0
    );
    const applianceTotal = (unpaidBill.applianceFees || []).reduce(
      (sum, item) => sum + (item.amount || 0),
      0
    );
    const amountDue = unpaidBill.rentAmount + applianceTotal + utilityTotal;

    // Show the reminder from 7 days out; the 3-day window gets its own style.
    const show = daysLeft <= 7;

    return res.status(200).json({
      show,
      isPaid: false,
      urgency,
      status: daysLeft < 0 ? "overdue" : daysLeft === 0 ? "due-today" : "upcoming",
      daysLeft,
      dueDate: unpaidBill.dueDate.toISOString().split("T")[0],
      amountDue,
      billingMonth: unpaidBill.billingMonth,
    });
  } catch (err) {
    console.error("[DUE DATE ALERT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};
