const express = require("express");
const mongoose = require("mongoose");
const authTenant = require("../middleware/authTenant");

const router = express.Router();
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function getPaymentModel() {
  try {
    return require("../models/Payment");
  } catch (err) {
    if (err.code === "MODULE_NOT_FOUND" && /models[\\/]Payment/.test(err.message)) {
      return null;
    }
    throw err;
  }
}

function getDateField(Payment) {
  if (Payment.schema.path("paymentDate")) return "paymentDate";
  if (Payment.schema.path("paidAt")) return "paidAt";
  return "createdAt";
}

function getTenantField(Payment) {
  return Payment.schema.path("tenant") ? "tenant" : "tenantId";
}

function getReceiptFields(Payment) {
  return [
    "tenant", "tenantId", "billing", "billingId", "amount", "status",
    "paymentDate", "paidAt", "createdAt", "method", "paymentMethod",
    "type", "referenceNumber", "receiptNumber", "receiptUrl", "receiptImage",
  ].filter((field) => Payment.schema.path(field)).join(" ");
}

function invalidNumber(value, min, max) {
  if (value === undefined) return false;
  const number = Number(value);
  return !Number.isInteger(number) || number < min || number > max;
}

router.get("/", authTenant, async (req, res) => {
  try {
    const Payment = getPaymentModel();
    if (!Payment) {
      return res.status(503).json({ message: "Payment records are not available until the payment integration is installed." });
    }

    const { month, year } = req.query;
    if (invalidNumber(month, 1, 12) || invalidNumber(year, 1900, 9999)) {
      return res.status(400).json({ message: "Month must be 1-12 and year must be a valid four-digit year." });
    }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const requestedLimit = Number.parseInt(req.query.limit, 10) || DEFAULT_LIMIT;
    const limit = Math.min(Math.max(requestedLimit, 1), MAX_LIMIT);
    const dateField = getDateField(Payment);
    const filter = { [getTenantField(Payment)]: req.tenant.id, status: "approved" };

    if (year !== undefined) {
      const start = new Date(Date.UTC(Number(year), month === undefined ? 0 : Number(month) - 1, 1));
      const end = month === undefined
        ? new Date(Date.UTC(Number(year) + 1, 0, 1))
        : new Date(Date.UTC(Number(year), Number(month), 1));
      filter[dateField] = { $gte: start, $lt: end };
    } else if (month !== undefined) {
      filter.$expr = { $eq: [{ $month: `$${dateField}` }, Number(month)] };
    }

    const query = Payment.find(filter)
      .sort({ [dateField]: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(getReceiptFields(Payment));
    if (Payment.schema.path("billing")) {
      query.populate("billing", "billingMonth dueDate");
    }

    const [payments, total] = await Promise.all([
      query.lean(),
      Payment.countDocuments(filter),
    ]);

    return res.status(200).json({
      payments,
      receipts: payments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      filters: { month: month === undefined ? null : Number(month), year: year === undefined ? null : Number(year) },
    });
  } catch (err) {
    console.error("[TENANT RECEIPT HISTORY ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

// GET /api/tenant/receipts/recent -> returns last 5 approved receipts (T-020 compatibility)
router.get("/recent", authTenant, async (req, res) => {
  try {
    const Payment = getPaymentModel();
    if (!Payment) {
      return res.status(503).json({ message: "Payment records are not available until the payment integration is installed." });
    }
    const dateField = getDateField(Payment);
    const filter = { [getTenantField(Payment)]: req.tenant.id, status: "approved" };
    const query = Payment.find(filter)
      .sort({ [dateField]: -1, _id: -1 })
      .limit(5)
      .select(getReceiptFields(Payment));
    if (Payment.schema.path("billing")) {
      query.populate("billing", "billingMonth dueDate");
    }
    const receipts = await query.lean();
    return res.status(200).json({ receipts, payments: receipts });
  } catch (err) {
    console.error("[RECENT RECEIPTS ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

router.get("/:paymentId", authTenant, async (req, res) => {
  try {
    const Payment = getPaymentModel();
    if (!Payment) {
      return res.status(503).json({ message: "Payment records are not available until the payment integration is installed." });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.paymentId)) {
      return res.status(404).json({ message: "Approved receipt not found." });
    }

    const query = Payment.findOne({
      _id: req.params.paymentId,
      [getTenantField(Payment)]: req.tenant.id,
      status: "approved",
    })
      .select(getReceiptFields(Payment));
    if (Payment.schema.path("billing")) {
      query.populate("billing", "billingMonth rentAmount utilityCharges dueDate");
    }
    const payment = await query
      .lean();

    if (!payment) {
      return res.status(404).json({ message: "Approved receipt not found." });
    }
    return res.status(200).json({ receipt: payment });
  } catch (err) {
    console.error("[TENANT RECEIPT DETAIL ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;