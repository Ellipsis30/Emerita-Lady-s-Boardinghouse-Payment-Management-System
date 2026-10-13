const express = require("express");
const crypto = require("crypto");
const QRCode = require("qrcode");
const authTenant = require("../middleware/authTenant");
const Payment = require("../models/Payment");
const Billing = require("../models/Billing");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// T-016 | POST /api/tenant/payment/qr
// Tenant pays by scanning an auto-generated QR code.
//
// Rules:
//   - Generates the QR code in the backend using the qrcode package.
//   - Returns the QR code data URL, amount, reference number, and payment ID.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { amount, billingId, type = "rent" } = req.body;

    let payableAmount = Number(amount);

    // If billingId provided, verify billing record
    let billingRecord = null;
    if (billingId) {
      billingRecord = await Billing.findOne({ _id: billingId, tenant: tenantId });
      if (!billingRecord) {
        return res.status(404).json({ message: "Billing record not found for this tenant." });
      }
      if (!payableAmount || isNaN(payableAmount)) {
        const utilityTotal = (billingRecord.utilityCharges || []).reduce(
          (sum, u) => sum + (u.amount || 0),
          0
        );
        payableAmount = billingRecord.rentAmount + utilityTotal;
      }
    }

    if (!payableAmount || isNaN(payableAmount) || payableAmount <= 0) {
      return res.status(400).json({ message: "A valid positive payment amount is required." });
    }

    // Generate unique reference number: PAY-YYYYMMDD-HEX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const referenceNumber = `PAY-${dateStr}-${randomHex}`;

    // Payload encoded inside QR code
    const qrPayload = JSON.stringify({
      merchant: "Emerita Lady's Boardinghouse",
      referenceNumber,
      amount: payableAmount,
      tenantId,
      billingId: billingRecord ? billingRecord._id : null,
      type,
      generatedAt: new Date().toISOString(),
    });

    // Auto-generate QR code as a base64 Data URL
    const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: "H",
      type: "image/png",
      margin: 2,
      color: {
        dark: "#1e1b4b", // deep indigo
        light: "#ffffff",
      },
    });

    // Create payment entry in DB
    const payment = new Payment({
      tenant: tenantId,
      billing: billingRecord ? billingRecord._id : null,
      amount: payableAmount,
      type: type || "rent",
      method: "qr",
      referenceNumber,
      receiptImage: null,
      status: "pending",
    });

    await payment.save();

    return res.status(200).json({
      message: "QR Code successfully generated.",
      referenceNumber,
      amount: payableAmount,
      qrCode: qrCodeDataUrl,
      paymentId: payment._id,
      status: payment.status,
      type: payment.type,
      method: payment.method,
      createdAt: payment.createdAt,
    });
  } catch (err) {
    console.error("[TENANT QR PAYMENT ERROR]", err);
    return res.status(500).json({ message: "Server error generating QR code payment." });
  }
});

module.exports = router;
