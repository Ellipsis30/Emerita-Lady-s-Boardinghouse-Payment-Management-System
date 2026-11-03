const express = require("express");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const router = express.Router();
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const authTenant = require("../middleware/authTenant");
const uploadReceipt = require("../middleware/upload");
const PAYMENT_TYPES = require("../config/paymentTypes");
const logActivity = require("../utils/logActivity");

// ── FEATURE FLAG: blocks receipt upload / proof submission when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");
router.use(featureFlag("digital_payment"));

// Delete the uploaded file if we reject the request after upload
function discardFile(file) {
  if (file && file.path) {
    fs.unlink(file.path, () => {});
  }
}

// GET /api/tenant/digital-payment/types
// Exposes canonical payment types to authenticated tenants
router.get("/types", authTenant, (req, res) => {
  return res.status(200).json({ paymentTypes: PAYMENT_TYPES });
});

// POST /api/tenant/digital-payment   (multipart/form-data)
// Fields: type ("rent" | "reservation"), referenceNumber, method ("qr" | "bank"), billingId?, receipt (file)
router.post("/", authTenant, uploadReceipt, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { billingId, type = "rent" } = req.body;
    const referenceNumber = (req.body.referenceNumber || "").trim();
    const method = req.body.method || "qr";

    // Validate method
    if (!["qr", "bank"].includes(method)) {
      discardFile(req.file);
      return res.status(400).json({ message: "Method must be qr or bank." });
    }

    // Validate type against server-side config
    const typeConfig = PAYMENT_TYPES[type];
    if (!typeConfig) {
      discardFile(req.file);
      return res.status(400).json({
        message: `Invalid payment type. Allowed types: ${Object.keys(PAYMENT_TYPES).join(", ")}.`,
      });
    }

    // Amount is derived strictly from server config — any client-supplied amount is ignored
    const amount = typeConfig.amount;

    if (!referenceNumber) {
      discardFile(req.file);
      return res.status(400).json({ message: "Transaction reference number is required." });
    }
    if (!req.file) {
      discardFile(req.file);
      return res.status(400).json({ message: "Please attach your payment receipt (JPG, PNG, or PDF)." });
    }

    let bill = null;
    if (billingId) {
      if (!mongoose.isValidObjectId(billingId)) {
        discardFile(req.file);
        return res.status(400).json({ message: "Invalid billing ID." });
      }
      bill = await Billing.findOne({ _id: billingId, tenant: tenantId });
      if (!bill) {
        discardFile(req.file);
        return res.status(404).json({ message: "Billing record not found for this tenant." });
      }
    } else if (type === "rent") {
      bill = await Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: -1 });
    }

    let payment;
    const existing = await Payment.findOne({ referenceNumber });
    if (existing) {
      if (
        existing.tenant.toString() === tenantId &&
        existing.status === "pending" &&
        !existing.receiptImage
      ) {
        // Attach receipt proof to the pending QR payment created during code generation
        existing.receiptImage = path.posix.join("uploads", "receipts", req.file.filename);
        existing.amount = amount;
        existing.type = type;
        existing.method = method;
        if (bill) existing.billing = bill._id;
        await existing.save();
        payment = existing;
      } else {
        discardFile(req.file);
        return res.status(409).json({ message: "This reference number has already been submitted." });
      }
    } else {
      payment = await Payment.create({
        tenant: tenantId,
        billing: bill ? bill._id : null,
        amount,
        type,
        method,
        referenceNumber,
        receiptImage: path.posix.join("uploads", "receipts", req.file.filename),
        status: "pending",
      });
    }

    logActivity(req, {
      actor:       { type: "tenant", id: tenantId },
      action:      "payment_submitted",
      description: `Tenant submitted a digital payment (${method.toUpperCase()}) of PHP ${Number(amount).toFixed(2)}.`,
      target:      payment.referenceNumber,
    }).catch(() => {});

    return res.status(201).json({
      message: "Payment submitted. Please wait for the landlady's approval.",
      payment,
    });
  } catch (err) {
    discardFile(req.file);
    console.error("[DIGITAL PAYMENT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;