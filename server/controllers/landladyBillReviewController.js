const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Notification = require("../models/Notification");
const sendEmail = require("../utils/sendEmail");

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
async function getBillList(req, res) {
  try {
    const bills = await Billing.find({})
      .populate("tenant", "firstName lastName email")
      .sort({ billingMonth: -1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      bills: bills.map((bill) => {
        const utilitiesTotal = (bill.utilityCharges || []).reduce((s, u) => s + u.amount, 0);
        const applianceTotal = (bill.applianceFees  || []).reduce((s, a) => s + a.amount, 0);
        return {
          id:              bill._id,
          tenant:          bill.tenant,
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
    await bill.save();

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