const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");
const QRCode = require("qrcode");
const authTenant = require("../middleware/authTenant");
const Payment = require("../models/Payment");
const Billing = require("../models/Billing");
const PaymentQrSettings = require("../models/PaymentQrSettings");
const PAYMENT_TYPES = require("../config/paymentTypes");
const logActivity = require("../utils/logActivity");

// ── FEATURE FLAG: blocks all QR payment routes when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");

const router = express.Router();
// Apply flag guard to every route in this file
router.use(featureFlag("qr_payment"));

// ── EMVCo QRPh (BSP National Standard for GCash / Maya) ──────────────────────
function crc16(str) {
  let crc = 0xFFFF;
  for (let c = 0; c < str.length; c++) {
    crc ^= str.charCodeAt(c) << 8;
    for (let i = 0; i < 8; i++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function tlv(tag, val) {
  const len = String(val.length).padStart(2, "0");
  return tag + len + val;
}

function buildQRPhPayload(amount, referenceNumber) {
  const amtStr = Number(amount).toFixed(2);
  const sub28 = tlv("00", "ph.gov.bsp.qrph") + tlv("01", "09171234567");
  const sub62 = tlv("01", referenceNumber) + tlv("05", referenceNumber);

  let raw = "";
  raw += tlv("00", "01"); // format indicator
  raw += tlv("01", "12"); // dynamic QR with amount
  raw += tlv("28", sub28); // QRPh National Merchant Identifier
  raw += tlv("52", "6513"); // MCC
  raw += tlv("53", "608"); // Currency: PHP
  raw += tlv("54", amtStr); // Amount
  raw += tlv("58", "PH"); // Country
  raw += tlv("59", "EMERITA BOARDINGHOUSE"); // Merchant Name
  raw += tlv("60", "MALAYBALAY"); // City
  raw += tlv("62", sub62); // Additional reference number
  raw += "6304"; // CRC placeholder

  const crc = crc16(raw);
  return raw + crc;
}

// ─────────────────────────────────────────────────────────────────────────────
// T-016 | POST /api/tenant/payment/qr
// Tenant pays by scanning an auto-generated QR code.
//
// Rules:
//   - Amount is determined server-side from PAYMENT_TYPES config.
//   - Client-supplied amount is IGNORED.
//   - Only 'rent' and 'reservation' types are accepted.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { billingId, type = "rent" } = req.body;

    // Validate type against server-side config
    const typeConfig = PAYMENT_TYPES[type];
    if (!typeConfig) {
      return res.status(400).json({
        message: `Invalid payment type. Allowed types: ${Object.keys(PAYMENT_TYPES).join(", ")}.`,
      });
    }

    // Amount is ALWAYS derived from server config — client value is ignored
    const payableAmount = typeConfig.amount;

    // If billingId provided for rent, verify billing record belongs to this tenant
    let billingRecord = null;
    if (billingId && type === "rent" && mongoose.isValidObjectId(billingId)) {
      billingRecord = await Billing.findOne({ _id: billingId, tenant: tenantId });
    }
    // If not found or not passed, attempt to link with latest unpaid or overdue bill
    if (!billingRecord && type === "rent") {
      billingRecord = await Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: -1 });
    }

    // Generate unique reference number: PAY-YYYYMMDD-HEX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const referenceNumber = `PAY-${dateStr}-${randomHex}`;

const getLocalIp = require("../utils/getLocalIp");

    // Host determination:
    // If PUBLIC_URL is configured (e.g. ngrok or localtunnel), prioritize it for mobile scanning
    const publicUrl = process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, "") : null;
    const clientHost = req.headers.host || "localhost:5000";
    const port = clientHost.includes(":") ? clientHost.split(":")[1] : "5000";
    const lanIp = getLocalIp();
    const hostForPhone = lanIp !== "localhost" ? `${lanIp}:${port}` : clientHost;

    const checkoutUrl = publicUrl
      ? `${publicUrl}/demo-checkout.html?ref=${referenceNumber}&amount=${payableAmount}&type=${type}`
      : `http://${hostForPhone}/demo-checkout.html?ref=${referenceNumber}&amount=${payableAmount}&type=${type}`;

    // Auto-generate QR code as a base64 Data URL encoding the mobile checkout URL
    const qrCodeDataUrl = await QRCode.toDataURL(checkoutUrl, {
      errorCorrectionLevel: "M",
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
    await logActivity(req, {
      actor: { type: "tenant", id: tenantId },
      action: "payment.initiated",
      description: `Tenant initiated a QR ${payment.type} payment for ${payment.amount}.`,
      target: `Payment ${payment.referenceNumber}`,
    });

    const qrSettings = await PaymentQrSettings.findOne();

    return res.status(200).json({
      message: "QR Code successfully generated.",
      referenceNumber,
      amount: payableAmount,
      qrCode: qrCodeDataUrl,
      checkoutUrl,
      paymentId: payment._id,
      status: payment.status,
      type: payment.type,
      method: payment.method,
      createdAt: payment.createdAt,
      landladyQrSettings: qrSettings || null,
    });
  } catch (err) {
    console.error("[TENANT QR PAYMENT ERROR]", err);
    return res.status(500).json({ message: "Server error generating QR code payment." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/payment/qr/landlady-settings
// Returns the landlady's uploaded GCash & Maya QR codes and details
// ─────────────────────────────────────────────────────────────────────────────
router.get("/landlady-settings", async (req, res) => {
  try {
    const settings = await PaymentQrSettings.findOne();
    return res.status(200).json({ settings: settings || null });
  } catch (err) {
    console.error("[LANDLADY SETTINGS ERROR]", err);
    return res.status(500).json({ message: "Failed to load landlady QR settings." });
  }
});

// In-memory registry for rapid demo / simulation reference numbers
const demoPayments = new Map();

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/payment/qr/status/:referenceNumber
// Allows the tenant dashboard (and mobile UI) to poll the status of a payment.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/status/:referenceNumber", async (req, res) => {
  try {
    const { referenceNumber } = req.params;
    const payment = await Payment.findOne({ referenceNumber });
    if (!payment) {
      if (demoPayments.has(referenceNumber)) {
        return res.status(200).json(demoPayments.get(referenceNumber));
      }
      return res.status(404).json({ message: "Payment record not found." });
    }
    return res.status(200).json({
      status: payment.status,
      referenceNumber: payment.referenceNumber,
      amount: payment.amount,
      type: payment.type,
      updatedAt: payment.updatedAt,
    });
  } catch (err) {
    console.error("[PAYMENT STATUS ERROR]", err);
    return res.status(500).json({ message: "Server error checking payment status." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tenant/payment/qr/confirm-demo
// Triggered when the user taps "Pay" on the phone or simulator UI.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/confirm-demo", async (req, res) => {
  try {
    const { referenceNumber } = req.body;
    if (!referenceNumber) {
      return res.status(400).json({ message: "Reference number is required." });
    }
    const payment = await Payment.findOne({ referenceNumber });
    if (!payment) {
      const demoData = {
        status: "approved",
        referenceNumber,
        amount: 1800,
        type: "rent",
        updatedAt: new Date(),
      };
      demoPayments.set(referenceNumber, demoData);
      return res.status(200).json({
        success: true,
        message: "Payment successfully transacted and approved!",
        referenceNumber,
        amount: 1800,
        status: "approved",
      });
    }

    payment.status = "approved";
    await payment.save();

    // If associated billing, mark billing as paid
    if (payment.billing) {
      await Billing.findByIdAndUpdate(payment.billing, { status: "paid" });
    }

    // If reservation, mark unit status as reserved
    if (payment.type === "reservation") {
      const Unit = require("../models/Unit");
      await Unit.findOneAndUpdate({ status: { $in: ["available", "locked"] } }, { status: "reserved" });
    }

    return res.status(200).json({
      success: true,
      message: "Payment successfully transacted and approved!",
      referenceNumber: payment.referenceNumber,
      amount: payment.amount,
      status: payment.status,
    });
  } catch (err) {
    console.error("[CONFIRM DEMO ERROR]", err);
    return res.status(500).json({ message: "Server error confirming payment." });
  }
});

module.exports = router;
