const express = require("express");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const router = express.Router();
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const authTenant = require("../middleware/authTenant");
const uploadReceipt = require("../middleware/upload");

// Delete the uploaded file if we reject the request after upload
function discardFile(file) {
  if (file) fs.unlink(file.path, () => {});
}

// POST /api/tenant/digital-payment   (multipart/form-data)
// Fields: amount, referenceNumber, method ("qr" | "bank"), billingId?, receipt (file)
router.post("/", authTenant, uploadReceipt, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { billingId } = req.body;
    const referenceNumber = (req.body.referenceNumber || "").trim();
    const method = req.body.method || "qr";
    const amount = Number(req.body.amount);

    if (!["qr", "bank"].includes(method)) {
      discardFile(req.file);
      return res.status(400).json({ message: "Method must be qr or bank." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      discardFile(req.file);
      return res.status(400).json({ message: "Enter a valid amount." });
    }
    if (!referenceNumber) {
      discardFile(req.file);
      return res.status(400).json({ message: "Transaction reference number is required." });
    }
    if (!req.file) {
      discardFile(req.file);
      return res.status(400).json({ message: "Please attach your payment receipt (JPG, PNG, or PDF)." });
    }

    let bill;
    if (billingId) {
      if (!mongoose.isValidObjectId(billingId)) {
        discardFile(req.file);
        return res.status(400).json({ message: "Invalid billing ID." });
      }
      bill = await Billing.findOne({ _id: billingId, tenant: tenantId });
    } else {
      bill = await Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: -1 });
    }
    if (!bill) {
      discardFile(req.file);
      return res.status(404).json({ message: "No pending bill found." });
    }

    const duplicate = await Payment.findOne({ referenceNumber });
    if (duplicate) {
      discardFile(req.file);
      return res.status(409).json({ message: "This reference number has already been submitted." });
    }

    const payment = await Payment.create({
      tenant: tenantId,
      billing: bill._id,
      amount,
      type: "rent",
      method,
      referenceNumber,
      receiptImage: path.posix.join("uploads", "receipts", req.file.filename),
      status: "pending",
    });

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