const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const Lease = require("../models/Lease");
const PAYMENT_TYPES = require("../config/paymentTypes");
const { notifyAdmin } = require("../utils/notifyAdmin");

// Same penalty logic as T-010 (tenantBilling.js): calculated every time, never stored
function calcPenalty(bill, now = new Date()) {
  const graceEnd = new Date(bill.dueDate);
  graceEnd.setDate(graceEnd.getDate() + (bill.gracePeriodDays || 0));
  const isPastGrace = now > graceEnd;
  const daysLate = isPastGrace
    ? Math.ceil((now - graceEnd) / (1000 * 60 * 60 * 24))
    : 0;
  return { isPastGrace, daysLate, penalty: daysLate * (bill.penaltyPerDay || 0) };
}

// GET /api/tenant/statement
exports.getStatement = async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    // Fetch tenant profile & assigned unit
    const [tenant, lease, unitAssigned, bill] = await Promise.all([
      Tenant.findById(tenantId).select("firstName lastName email").lean(),
      Lease.findOne({ tenant: tenantId, status: { $in: ["active", "pending"] } })
        .populate("unit", "unitNumber roomType")
        .sort({ startDate: -1 })
        .lean(),
      Unit.findOne({ currentTenant: tenantId }).select("unitNumber roomType").lean(),
      Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue", "paid"] },
        reviewStatus: "sent",
      }).sort({ dueDate: -1 }),
    ]);

    if (!bill) {
      return res.status(404).json({ message: "No current billing statement found." });
    }

    const { isPastGrace, daysLate, penalty } = calcPenalty(bill);

    // Check if there is a pending payment for this bill
    const pendingPayment = await Payment.findOne({
      tenant: tenantId,
      billing: bill._id,
      status: "pending",
    });

    let displayStatus = bill.status === "paid" ? "Paid" : (bill.status === "overdue" || isPastGrace ? "Overdue" : "Unpaid");
    if (pendingPayment) {
      displayStatus = "Pending Verification";
    }

    // Rent comes canonical from PAYMENT_TYPES config, falling back to bill.rentAmount
    const rentAmount = PAYMENT_TYPES.rent ? PAYMENT_TYPES.rent.amount : (bill.rentAmount || 1800);

    const utilities = (bill.utilityCharges || []).map((u) => ({
      label: u.label,
      amount: Number(u.amount) || 0,
    }));
    const applianceFees = (bill.applianceFees || []).map((a) => ({
      name: a.name,
      amount: Number(a.amount) || 0,
    }));

    const utilitiesTotal = utilities.reduce((s, u) => s + u.amount, 0);
    const applianceTotal = applianceFees.reduce((s, a) => s + a.amount, 0);
    const totalDue = rentAmount + utilitiesTotal + applianceTotal + penalty;

    const unitInfo = unitAssigned || lease?.unit || null;
    const roomUnit = unitInfo ? `Unit ${unitInfo.unitNumber}${unitInfo.roomType ? ` (${unitInfo.roomType})` : ""}` : "Not assigned";

    return res.status(200).json({
      billingId: bill._id,
      tenantName: tenant ? `${tenant.firstName} ${tenant.lastName}`.trim() : "Tenant",
      roomUnit,
      billingMonth: bill.billingMonth,
      dueDate: bill.dueDate,
      status: displayStatus,
      rawStatus: bill.status,
      hasPendingPayment: !!pendingPayment,
      lines: {
        rent: rentAmount,
        utilities,
        applianceFees,
        penalty: {
          amount: penalty,
          daysLate,
          penaltyPerDay: bill.penaltyPerDay || 0,
          graceStatus: isPastGrace ? "past grace period" : "within grace period",
          reason: daysLate > 0 ? `Late payment (${daysLate} days past grace period)` : "None",
          dateApplied: isPastGrace ? bill.dueDate : null,
        },
      },
      subtotals: {
        rentSubtotal: rentAmount,
        utilitiesTotal,
        applianceTotal,
        penaltyTotal: penalty,
      },
      totalDue,
    });
  } catch (err) {
    console.error("[STATEMENT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// POST /api/tenant/statement/report
// Tenant flags a charge that looks wrong; it lands in the admin notification bell.
exports.reportBill = async (req, res) => {
  try {
    const item = typeof req.body?.item === "string" ? req.body.item.trim().slice(0, 80) : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";

    if (message.length < 5) {
      return res.status(400).json({ message: "Describe what looks wrong with this charge." });
    }
    if (message.length > 500) {
      return res.status(400).json({ message: "Keep the report under 500 characters." });
    }

    const [tenant, bill] = await Promise.all([
      Tenant.findById(req.tenant.id).select("firstName lastName").lean(),
      Billing.findOne({ tenant: req.tenant.id, reviewStatus: "sent" })
        .sort({ dueDate: -1 })
        .select("billingMonth")
        .lean(),
    ]);

    const name = tenant ? `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim() : "";
    const period = bill?.billingMonth
      ? new Date(bill.billingMonth).toLocaleDateString("en-PH", { month: "long", year: "numeric" })
      : "Current bill";

    await notifyAdmin({
      type: "bill_report",
      title: `Bill report — ${item || "charge"} (${period})`,
      message: `${name || "A tenant"} reported: ${message}`,
      link: "/admin/bill-review",
      refId: bill ? String(bill._id) : null,
    });

    return res.status(201).json({ message: "Report sent to the landlady." });
  } catch (err) {
    console.error("[BILL REPORT ERROR]", err);
    return res.status(500).json({ message: "Could not send the report. Please try again." });
  }
};
