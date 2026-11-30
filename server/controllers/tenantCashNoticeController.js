const crypto = require("crypto");
const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const PAYMENT_TYPES = require("../config/paymentTypes");
const logActivity = require("../utils/logActivity");
const { notifyAdmin, tenantDisplayName } = require("../utils/notifyAdmin");

exports.createCashNotice = async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { billingId, remarks } = req.body;

    let bill = null;
    if (billingId && mongoose.isValidObjectId(billingId)) {
      bill = await Billing.findOne({ _id: billingId, tenant: tenantId });
    }
    if (!bill) {
      bill = await Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: -1 });
    }

    // Determine amount: client-provided, bill total, or canonical rent config
    let amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      if (bill) {
        const applianceTotal = (bill.applianceFees || []).reduce((s, a) => s + (a.amount || 0), 0);
        const utilityTotal = (bill.utilityCharges || []).reduce((s, u) => s + (u.amount || 0), 0);
        amount = bill.rentAmount + applianceTotal + utilityTotal;
      } else {
        amount = PAYMENT_TYPES.rent?.amount || 1100;
      }
    }

    // Check for existing pending cash notice
    const existing = await Payment.findOne({
      tenant: tenantId,
      billing: bill ? bill._id : null,
      method: "cash",
      status: "pending",
    });

    if (existing) {
      return res.status(200).json({
        message: "A cash payment notice is already pending landlady approval.",
        referenceNumber: existing.referenceNumber,
        amount: existing.amount,
        payment: existing,
      });
    }

    // Generate unique reference number: CSH-YYYYMMDD-HEX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const referenceNumber = `CSH-${dateStr}-${randomHex}`;

    const payment = await Payment.create({
      tenant: tenantId,
      billing: bill ? bill._id : null,
      amount,
      type: "rent",
      method: "cash",
      referenceNumber,
      receiptImage: null,
      status: "pending",
    });

    await logActivity(req, {
      actor: { type: "tenant", id: tenantId },
      action: "payment.submitted",
      description: `Tenant submitted a cash payment notice of PHP ${payment.amount.toFixed(2)}.`,
      target: `Payment ${payment.referenceNumber}`,
    });
    const displayName = await tenantDisplayName(tenantId);
    notifyAdmin({
      type: "cash_notice",
      title: "Cash payment notice",
      message: `${displayName} will pay ₱${payment.amount.toFixed(2)} in cash (${referenceNumber}).`,
      link: "/admin/transactions",
      refId: referenceNumber,
    });
    return res.status(201).json({
      message: "Cash payment notice successfully sent. Please hand over the cash to the landlady.",
      referenceNumber,
      amount: payment.amount,
      payment,
    });
  } catch (err) {
    console.error("[CASH NOTICE ERROR]", err);
    return res.status(500).json({ message: "Server error sending cash notice." });
  }
};
