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
const ocrSpace = require("../utils/ocrSpace");
const cloudinaryUtil = require("../utils/cloudinary");
const { isEnabled } = require("../config/featureFlags");

// ── FEATURE FLAG: blocks receipt upload / proof submission when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");
router.use(featureFlag("digital_payment"));

// ── Helper: discard local disk file if request is rejected after upload ───────
function discardFile(file) {
  // Only delete disk files — Cloudinary URLs are managed remotely
  if (file && file.path && !file.cloudinaryUrl) {
    fs.unlink(file.path, () => {});
  }
}

// GET /api/tenant/digital-payment/types
// Exposes canonical payment types and integration status to authenticated tenants
router.get("/types", authTenant, (req, res) => {
  return res.status(200).json({
    paymentTypes: PAYMENT_TYPES,
    cloudinaryEnabled: isEnabled("cloudinary") && cloudinaryUtil.isConfigured(),
    ocrEnabled: isEnabled("ocr_space") && ocrSpace.isConfigured(),
  });
});

// POST /api/tenant/digital-payment/ocr-preview  (multipart/form-data, field: receipt)
// Quick OCR scan of an uploaded receipt for client-side auto-fill preview.
// Does NOT create any payment record — just returns extracted fields.
router.post("/ocr-preview", authTenant, uploadReceipt, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded." });
  }

  if (!isEnabled("ocr_space") || !ocrSpace.isConfigured()) {
    discardFile(req.file);
    return res.status(200).json({
      referenceNumber: null,
      amount: null,
      reason: !isEnabled("ocr_space")
        ? "OCR service is disabled via technical settings."
        : "OCR service not configured.",
    });
  }

  try {
    const result = await ocrSpace.scanReceipt({
      imageUrl: req.file.cloudinaryUrl || null,
      filePath: req.file.path || null,
    });
    // Discard the preview file from disk (Cloudinary upload already permanent)
    discardFile(req.file);
    return res.status(200).json({
      referenceNumber: result.referenceNumber,
      amount: result.amount,
    });
  } catch (err) {
    discardFile(req.file);
    console.warn("[OCR PREVIEW ERROR]", err.message);
    return res.status(200).json({ referenceNumber: null, amount: null, error: err.message });
  }
});

// POST /api/tenant/digital-payment   (multipart/form-data)
// Fields: type ("rent" | "reservation"), referenceNumber, method ("qr" | "bank"), billingId?, receipt (file)
router.post("/", authTenant, uploadReceipt, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { billingId, type = "rent" } = req.body;
    let referenceNumber = (req.body.referenceNumber || "").trim();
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

    if (!req.file) {
      return res.status(400).json({ message: "Please attach your payment receipt (JPG, PNG, or PDF)." });
    }

    // ── OCR.space: Auto-extract reference number from the uploaded receipt ──
    let ocrResult = null;
    let ocrReferenceNumber = null;
    let ocrAmount = null;

    if (isEnabled("ocr_space") && ocrSpace.isConfigured()) {
      try {
        ocrResult = await ocrSpace.scanReceipt({
          imageUrl: req.file.cloudinaryUrl || null,     // prefer Cloudinary URL (no re-upload needed)
          filePath: req.file.path || null,              // fallback to local disk path
        });
        ocrReferenceNumber = ocrResult.referenceNumber;
        ocrAmount = ocrResult.amount;

        // If the tenant did NOT manually type a reference number,
        // use the one extracted from the receipt automatically.
        if (!referenceNumber && ocrReferenceNumber) {
          referenceNumber = ocrReferenceNumber;
        }
      } catch (ocrErr) {
        // OCR failure is non-fatal — log it and continue
        console.warn("[OCR.space WARNING] Could not scan receipt:", ocrErr.message);
      }
    }

    // After OCR attempt — still require a reference number
    if (!referenceNumber) {
      discardFile(req.file);
      return res.status(400).json({
        message: "Transaction reference number is required. We could not auto-read it from your screenshot — please type it manually.",
      });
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

    // receiptStoragePath is set by upload middleware:
    //   • Cloudinary mode → permanent HTTPS URL
    //   • Disk mode       → "uploads/receipts/filename.jpg"
    const receiptStoragePath = req.file.receiptStoragePath;

    let payment;
    const existing = await Payment.findOne({ referenceNumber });
    if (existing) {
      if (
        existing.tenant.toString() === tenantId &&
        existing.status === "pending" &&
        !existing.receiptImage
      ) {
        // Attach receipt proof to the pending QR payment created during code generation
        existing.receiptImage = receiptStoragePath;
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
        receiptImage: receiptStoragePath,
        status: "pending",
      });
    }

    await logActivity(req, {
      actor: { type: "tenant", id: tenantId },
      action: "payment.submitted",
      description: `Tenant submitted a ${payment.method} ${payment.type} payment for ${payment.amount}.`,
      target: `Payment ${payment.referenceNumber}`,
    });

    return res.status(201).json({
      message: "Payment submitted. Please wait for the landlady's approval.",
      payment,
      // OCR metadata returned to client for transparency
      ocr: isEnabled("ocr_space") && ocrSpace.isConfigured()
        ? {
            extracted: !!ocrResult,
            referenceNumber: ocrReferenceNumber,
            amount: ocrAmount,
            autoFilled: !!ocrReferenceNumber && !req.body.referenceNumber?.trim(),
          }
        : {
            extracted: false,
            reason: !isEnabled("ocr_space")
              ? "OCR service is disabled via technical settings."
              : "OCR service not configured.",
          },
      // Storage metadata for debugging / transparency
      storage: {
        mode: isEnabled("cloudinary") && cloudinaryUtil.isConfigured() ? "cloudinary" : "local",
        url: isEnabled("cloudinary") && cloudinaryUtil.isConfigured() ? receiptStoragePath : null,
      },
    });
  } catch (err) {
    discardFile(req.file);
    console.error("[DIGITAL PAYMENT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;
