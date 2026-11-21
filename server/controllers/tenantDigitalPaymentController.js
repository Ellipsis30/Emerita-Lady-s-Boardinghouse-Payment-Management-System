const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const PAYMENT_TYPES = require("../config/paymentTypes");
const logActivity = require("../utils/logActivity");
const { notifyAdmin, tenantDisplayName } = require("../utils/notifyAdmin");
const ocrSpace = require("../utils/ocrSpace");
const cloudinaryUtil = require("../utils/cloudinary");
const { isEnabled } = require("../config/featureFlags");

// ── Helper: discard local disk file if request is rejected after upload ───────
function discardFile(file) {
  // Only delete disk files — Cloudinary URLs are managed remotely
  if (file && file.path && !file.cloudinaryUrl) {
    fs.unlink(file.path, () => {});
  }
}

exports.getTypes = async (req, res) => {
  let rentAmount = PAYMENT_TYPES.rent?.amount || 1100;

  if (req.tenant?.id) {
    try {
      const bill = await Billing.findOne({
        tenant: req.tenant.id,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ billingMonth: -1, dueDate: -1 });

      if (bill) {
        const applianceTotal = (bill.applianceFees || []).reduce((s, a) => s + (a.amount || 0), 0);
        const utilityTotal = (bill.utilityCharges || []).reduce((s, u) => s + (u.amount || 0), 0);
        rentAmount = bill.rentAmount + applianceTotal + utilityTotal;
      }
    } catch (e) {
      console.error("[GET TYPES BILL ERROR]", e.message);
    }
  }

  const types = {
    ...PAYMENT_TYPES,
    rent: {
      label: PAYMENT_TYPES.rent?.label || "Monthly Rent Payment",
      amount: rentAmount,
    },
  };

  return res.status(200).json({
    paymentTypes: types,
    cloudinaryEnabled: isEnabled("cloudinary") && cloudinaryUtil.isConfigured(),
    ocrEnabled: isEnabled("ocr_space") && ocrSpace.isConfigured(),
  });
};

exports.ocrPreview = async (req, res) => {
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
      buffer: req.file.buffer || null,
      fileName: req.file.originalname || null,
      mimeType: req.file.mimetype || null,
    });
    // Discard the preview file from disk if disk mode was used
    discardFile(req.file);
    return res.status(200).json({
      referenceNumber: result.referenceNumber,
      amount: result.amount,
      rawText: result.rawText,
    });
  } catch (err) {
    discardFile(req.file);
    console.warn("[OCR PREVIEW ERROR]", err.message);
    return res.status(200).json({ referenceNumber: null, amount: null, error: err.message });
  }
};

exports.createPayment = async (req, res) => {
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

    // Amount is derived strictly from server config / bill — any client-supplied amount is ignored
    let amount = typeConfig.amount;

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
          buffer: req.file.buffer || null,
          fileName: req.file.originalname || null,
          mimeType: req.file.mimetype || null,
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

    if (type === "rent" && bill) {
      const applianceTotal = (bill.applianceFees || []).reduce((s, a) => s + (a.amount || 0), 0);
      const utilityTotal = (bill.utilityCharges || []).reduce((s, u) => s + (u.amount || 0), 0);
      amount = bill.rentAmount + applianceTotal + utilityTotal;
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

    notifyAdmin({
      type: "payment",
      title: "Payment waiting for approval",
      message: `${await tenantDisplayName(tenantId)} uploaded a ${payment.method} payment of ₱${payment.amount.toFixed(2)} (${payment.referenceNumber}).`,
      link: "/admin/transactions",
      refId: payment.referenceNumber,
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
};
