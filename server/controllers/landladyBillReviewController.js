const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const Lease = require("../models/Lease");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");
const sendEmail = require("../utils/sendEmail");
const googleCalendar = require("../utils/googleCalendar");

function calculatePenalty(bill, now = new Date()) {
  const graceEndDate = new Date(bill.dueDate);
  graceEndDate.setDate(
    graceEndDate.getDate() + (bill.gracePeriodDays || 0)
  );

  const isPastGrace = now > graceEndDate;
  const daysLate = isPastGrace
    ? Math.ceil((now - graceEndDate) / (1000 * 60 * 60 * 24))
    : 0;

  return {
    daysLate,
    penalty: daysLate * (bill.penaltyPerDay || 0),
    graceEndDate,
  };
}

// GET /api/landlady/billing
// Returns a full list of billing records used by the Tenant Bills page.
// Includes rentAmount, utilityCharges, applianceFees, and computed totals so both
// pages can read the same endpoint without a data-shape mismatch.
// Also auto-initializes draft billing records for any active tenant/reservation
// who does not yet have a bill for the current month.
async function getBillList(req, res) {
  try {
    const now = new Date();
    const currentBillingMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));

    // 1. Ensure all active tenants (or tenants with reservations/leases) have a current bill
    const activeTenants = await Tenant.find({ isActive: { $ne: false } })
      .select("_id firstName lastName email")
      .lean();

    const currentBills = await Billing.find({ billingMonth: currentBillingMonth })
      .select("tenant")
      .lean();
    const billedTenantIds = new Set(currentBills.map((b) => String(b.tenant)));

    for (const tenant of activeTenants) {
      if (!billedTenantIds.has(String(tenant._id))) {
        // Find if tenant has a lease, assigned unit, or room reservation
        const [assignedUnit, openLease, reservation] = await Promise.all([
          Unit.findOne({ currentTenant: tenant._id }).select("unitNumber monthlyRent").lean(),
          Lease.findOne({ tenant: tenant._id, status: { $in: ["active", "pending"] } })
            .populate("unit", "unitNumber monthlyRent")
            .lean(),
          Payment.findOne({ tenant: tenant._id, type: "reservation", status: { $in: ["pending", "approved"] } })
            .populate("unit", "unitNumber monthlyRent")
            .lean(),
        ]);

        const targetUnit = openLease?.unit || assignedUnit || reservation?.unit;
        const rentAmount = targetUnit?.monthlyRent || 1100;

        // Keep the tenant's established billing day instead of always using the 25th.
        const lastBill = await Billing.findOne({ tenant: tenant._id })
          .sort({ billingMonth: -1 })
          .select("dueDate")
          .lean();
        const billingDay = lastBill?.dueDate ? new Date(lastBill.dueDate).getUTCDate() : 25;
        const lastDayOfMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0)).getUTCDate();

        try {
          await Billing.create({
            tenant: tenant._id,
            billingMonth: currentBillingMonth,
            rentAmount,
            utilityCharges: [],
            applianceFees: [],
            dueDate: new Date(Date.UTC(now.getFullYear(), now.getMonth(), Math.min(billingDay, lastDayOfMonth))),
            gracePeriodDays: 5,
            penaltyPerDay: 20,
            status: "unpaid",
            reviewStatus: "draft",
          });
        } catch (createErr) {
          console.error("[AUTO INIT BILL ERROR]", createErr.message);
        }
      }
    }

    // 2. Query all bills
    const bills = await Billing.find({})
      .populate("tenant", "firstName lastName email")
      .sort({ billingMonth: -1, createdAt: -1 })
      .lean();

    // 3. Batch lookup assigned or reserved rooms for each tenant
    const tenantIds = bills.map((b) => b.tenant?._id).filter(Boolean);
    const [units, leases, reservations] = await Promise.all([
      Unit.find({ currentTenant: { $in: tenantIds } }).select("unitNumber currentTenant").lean(),
      Lease.find({ tenant: { $in: tenantIds }, status: { $in: ["active", "pending"] } })
        .populate("unit", "unitNumber")
        .lean(),
      Payment.find({ tenant: { $in: tenantIds }, type: "reservation", status: { $in: ["pending", "approved"] } })
        .populate("unit", "unitNumber")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const unitByTenant = new Map(units.map((u) => [String(u.currentTenant), u.unitNumber]));
    const leaseByTenant = new Map(leases.map((l) => [String(l.tenant), l.unit?.unitNumber]));
    const resByTenant = new Map(reservations.map((r) => [String(r.tenant), r.unit?.unitNumber]));

    return res.status(200).json({
      bills: bills.map((bill) => {
        const tId = bill.tenant ? String(bill.tenant._id) : "";
        const roomNumber = leaseByTenant.get(tId) || unitByTenant.get(tId) || resByTenant.get(tId) || null;
        const utilitiesTotal = (bill.utilityCharges || []).reduce((s, u) => s + u.amount, 0);
        const applianceTotal = (bill.applianceFees  || []).reduce((s, a) => s + a.amount, 0);
        return {
          id:              bill._id,
          tenant:          bill.tenant,
          roomNumber,
          billingMonth:    bill.billingMonth,
          dueDate:         bill.dueDate,
          rentAmount:      bill.rentAmount,
          utilityCharges:  bill.utilityCharges  || [],
          applianceFees:   bill.applianceFees   || [],
          reviewStatus:    bill.reviewStatus,
          paymentStatus:   bill.status,
          totals: {
            rent:          bill.rentAmount,
            utilities:     utilitiesTotal,
            applianceFees: applianceTotal,
            subtotal:      bill.rentAmount + utilitiesTotal + applianceTotal,
          },
        };
      }),
    });
  } catch (err) {
    console.error("[LANDLADY BILL LIST ERROR]", err);
    return res.status(500).json({ message: "Server error loading billing list." });
  }
}
// GET /api/landlady/billing/:billingId/review
async function getBillReview(req, res) {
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

    // Resolve tenant's assigned or reserved room
    const tId = bill.tenant?._id;
    const [unit, lease, reservation] = await Promise.all([
      Unit.findOne({ currentTenant: tId }).select("unitNumber").lean(),
      Lease.findOne({ tenant: tId, status: { $in: ["active", "pending"] } })
        .populate("unit", "unitNumber")
        .lean(),
      Payment.findOne({ tenant: tId, type: "reservation", status: { $in: ["pending", "approved"] } })
        .populate("unit", "unitNumber")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const roomNumber = lease?.unit?.unitNumber || unit?.unitNumber || reservation?.unit?.unitNumber || null;

    const { daysLate, penalty, graceEndDate } = calculatePenalty(bill);

    const rentLine = {
      type: "rent",
      label: "Rent",
      amount: bill.rentAmount,
    };

    const applianceLines = (bill.applianceFees || []).map((fee) => ({
      type: "appliance",
      label: fee.name,
      amount: fee.amount,
      recurring: Boolean(fee.recurring),
    }));

    const applianceTotal = applianceLines.reduce(
      (sum, line) => sum + line.amount,
      0
    );

    const total = bill.rentAmount + applianceTotal + penalty;

    return res.status(200).json({
      bill: {
        id: bill._id,
        tenant: bill.tenant,
        roomNumber,
        billingMonth: bill.billingMonth,
        dueDate: bill.dueDate,
        reviewStatus: bill.reviewStatus,
        paymentStatus: bill.status,
        includedServices: "Water, electricity, and Wi-Fi included",
        lines: [
          rentLine,
          ...applianceLines,
          {
            type: "penalty",
            label:
              daysLate > 0
                ? `Late payment penalty (${daysLate} day(s))`
                : "Late payment penalty",
            amount: penalty,
          },
        ],
        penalty: {
          amount: penalty,
          daysLate,
          penaltyPerDay: bill.penaltyPerDay || 0,
          gracePeriodDays: bill.gracePeriodDays || 0,
          graceEndDate,
        },
        totals: {
          rent: bill.rentAmount,
          applianceFees: applianceTotal,
          penalty,
          total,
        },
      },
    });
  } catch (err) {
    console.error("[LANDLADY BILL REVIEW GET ERROR]", err);
    return res.status(500).json({
      message: "Server error loading the billing review.",
    });
  }
}

// PATCH /api/landlady/billing/:billingId/review
// Updates editable bill lines before the bill is sent.
async function updateBillReview(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.billingId)) {
      return res.status(400).json({ message: "Invalid billing ID." });
    }

    const { rentAmount, applianceFees } = req.body;

    if (
      typeof rentAmount !== "number" ||
      !Number.isFinite(rentAmount) ||
      rentAmount < 0
    ) {
      return res.status(400).json({
        message: "Rent amount must be a non-negative number.",
      });
    }

    if (!Array.isArray(applianceFees)) {
      return res.status(400).json({
        message: "applianceFees must be an array.",
      });
    }

    const normalizedFees = [];

    for (const fee of applianceFees) {
      const name =
        fee && typeof fee.name === "string" ? fee.name.trim() : "";

      if (
        !name ||
        typeof fee.amount !== "number" ||
        !Number.isFinite(fee.amount) ||
        fee.amount < 0
      ) {
        return res.status(400).json({
          message:
            "Each appliance fee must have a name and a non-negative amount.",
        });
      }

      normalizedFees.push({
        name,
        amount: Math.round(fee.amount * 100) / 100,
        recurring: Boolean(fee.recurring),
        approvedAt: null,
      });
    }

    const bill = await Billing.findById(req.params.billingId);

    if (!bill) {
      return res.status(404).json({
        message: "Billing record not found.",
      });
    }

    // Note: Lock removed for testing flexibility. Bills can be updated multiple times.
    bill.rentAmount = rentAmount;
    bill.applianceFees = normalizedFees;
    bill.reviewStatus = "draft";
    bill.approvedAt = null;

    await bill.save();

    const applianceTotal = normalizedFees.reduce(
      (sum, fee) => sum + fee.amount,
      0
    );

    return res.status(200).json({
      message: "Billing review updated.",
      bill: {
        id: bill._id,
        rentAmount: bill.rentAmount,
        applianceFees: bill.applianceFees,
        reviewStatus: bill.reviewStatus,
        approvedAt: bill.approvedAt,
        totals: {
          rent: bill.rentAmount,
          applianceFees: applianceTotal,
          penalty: 0,
          total: bill.rentAmount + applianceTotal,
        },
      },
    });
  } catch (err) {
    console.error("[LANDLADY BILL REVIEW UPDATE ERROR]", err);
    return res.status(500).json({
      message: "Server error updating the billing review.",
    });
  }
}

// POST /api/landlady/billing/:billingId/approve-send
// Approves the final bill, marks it as sent, and emails the tenant.
async function approveSendBill(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.billingId)) {
      return res.status(400).json({ message: "Invalid billing ID." });
    }

    const bill = await Billing.findById(req.params.billingId).populate(
      "tenant",
      "firstName lastName email"
    );

    if (!bill) {
      return res.status(404).json({
        message: "Billing record not found.",
      });
    }

    // Note: Lock removed for testing flexibility. Bills can be approved & re-sent multiple times.
    if (!bill.tenant || !bill.tenant.email) {
      return res.status(400).json({
        message: "The tenant does not have a valid email address.",
      });
    }

    const { daysLate, penalty } = calculatePenalty(bill);

    const applianceTotal = (bill.applianceFees || []).reduce(
      (sum, fee) => sum + fee.amount,
      0
    );

    const total = bill.rentAmount + applianceTotal + penalty;
    const tenantName = [
      bill.tenant.firstName,
      bill.tenant.lastName,
    ]
      .filter(Boolean)
      .join(" ") || "Tenant";

    const applianceRows = (bill.applianceFees || []).length
      ? bill.applianceFees
        .map(
          (fee) =>
            `<li>${fee.name}: ₱${fee.amount.toFixed(2)}</li>`
        )
        .join("")
      : "<li>No additional appliance fees</li>";

    bill.reviewStatus = "sent";
    bill.approvedAt = new Date();
    // Approving the bill approves the fees it carries. One-time fees are then
    // settled with the bill; only recurring ones are carried to the next month.
    bill.applianceFees = (bill.applianceFees || []).map((fee) => ({
      name: fee.name,
      amount: fee.amount,
      recurring: Boolean(fee.recurring),
      approvedAt: fee.approvedAt || bill.approvedAt,
    }));
    await bill.save();
    googleCalendar.syncBillQuietly(bill._id);

    const billingMonth = bill.billingMonth.toLocaleDateString("en-PH", {
      month: "long",
      year: "numeric",
    });
    Notification.create({
      tenant: bill.tenant._id,
      type: "billing",
      title: "Billing statement posted",
      message: `Your ${billingMonth} billing statement is ready. Total due: ₱${total.toFixed(2)} · Due ${bill.dueDate.toLocaleDateString("en-PH")}.`,
      sentBy: req.landlady.id,
    }).catch((err) => console.error("[TENANT BILL NOTICE ERROR]", err.message));

    try {
      await sendEmail({
        to: bill.tenant.email,
        subject: "Your Emerita Boardinghouse billing statement",
        html: `
          <h2>Hello ${tenantName},</h2>
          <p>Your billing statement has been approved and sent.</p>
          <p><strong>Rent:</strong> ₱${bill.rentAmount.toFixed(2)}</p>
          <p><strong>Water, electricity, and Wi-Fi:</strong> Included in rent</p>
          <p><strong>Appliance fees:</strong></p>
          <ul>${applianceRows}</ul>
          <p><strong>Penalty:</strong> ₱${penalty.toFixed(2)}</p>
          <p><strong>Total due:</strong> ₱${total.toFixed(2)}</p>
          <p>Due date: ${bill.dueDate.toLocaleDateString("en-PH")}</p>
        `,
      });
    } catch (emailError) {
      console.error("[BILLING EMAIL ERROR]", emailError);
      return res.status(500).json({
        message:
          "Bill was marked as sent, but the tenant email could not be delivered.",
      });
    }

    return res.status(200).json({
      message: "Bill approved and sent to the tenant.",
      bill: {
        id: bill._id,
        reviewStatus: bill.reviewStatus,
        approvedAt: bill.approvedAt,
        total,
        daysLate,
      },
    });
  } catch (err) {
    console.error("[LANDLADY BILL APPROVE-SEND ERROR]", err);
    return res.status(500).json({
      message: "Server error approving and sending the bill.",
    });
  }
}

// POST /api/landlady/billing/:billingId/reset-draft
// Resets a bill back to draft status so it can be re-tested from scratch.
async function resetBillDraft(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.billingId)) {
      return res.status(400).json({ message: "Invalid billing ID." });
    }

    const bill = await Billing.findById(req.params.billingId);
    if (!bill) {
      return res.status(404).json({
        message: "Billing record not found.",
      });
    }

    bill.reviewStatus = "draft";
    bill.approvedAt = null;
    await bill.save();

    return res.status(200).json({
      message: "Bill reset to draft status successfully.",
      bill: {
        id: bill._id,
        reviewStatus: bill.reviewStatus,
        approvedAt: bill.approvedAt,
      },
    });
  } catch (err) {
    console.error("[LANDLADY BILL RESET DRAFT ERROR]", err);
    return res.status(500).json({
      message: "Server error resetting bill to draft.",
    });
  }
}

module.exports = {
  getBillList,
  getBillReview,
  updateBillReview,
  approveSendBill,
  resetBillDraft,
};