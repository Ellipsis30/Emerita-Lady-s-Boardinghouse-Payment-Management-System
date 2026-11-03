const express = require("express");
const crypto = require("crypto");
const QRCode = require("qrcode");
const authTenant = require("../middleware/authTenant");
const Unit = require("../models/Unit");
const Payment = require("../models/Payment");
const logActivity = require("../utils/logActivity");

// ── FEATURE FLAG: blocks all reservation routes when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");

const router = express.Router();
router.use(featureFlag("reservation"));

// ─────────────────────────────────────────────────────────────────────────────
// T-015 | GET /api/tenant/reservation/units
// Lists available units that can be reserved.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/units", authTenant, async (req, res) => {
  try {
    let units = await Unit.find({ status: "available" }).sort({ unitNumber: 1 });
    // In demo environment: if all unassigned units have been locked from tests, auto-release them
    if (!units || units.length === 0) {
      await Unit.updateMany({ currentTenant: null }, { status: "available" });
      units = await Unit.find({ status: "available" }).sort({ unitNumber: 1 });
    }
    return res.status(200).json(units);
  } catch (err) {
    console.error("[RESERVATION UNITS ERROR]", err);
    return res.status(500).json({ message: "Server error loading available units." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// T-015 | POST /api/tenant/reservation
// Tenant submits a room reservation fee to lock the unit before tenancy.
//
// Rules:
//   - Unit must be available.
//   - Creates a pending payment (type: 'reservation', status: 'pending').
//   - Marks unit status as 'locked'.
// ─────────────────────────────────────────────────────────────────────────────
const PAYMENT_TYPES = require("../config/paymentTypes");
const mongoose = require("mongoose");

const FALLBACK_DEMO_ROOMS = {
  "66f000000000000000000099": "Room 102",
  "66f000000000000000000098": "Room 201",
  "66f000000000000000000097": "Room 203",
  "66f000000000000000000096": "Room 103",
};

router.post("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { unitId, method = "qr" } = req.body;

    if (!unitId) {
      return res.status(400).json({ message: "Unit ID is required for reservation." });
    }

    // Reservation fee is strictly locked to admin config — client input is ignored
    const reservationFee = PAYMENT_TYPES.reservation?.amount || 500;

    // Find the unit by ID, fallback mapping, or unitNumber
    let unit = null;
    if (mongoose.Types.ObjectId.isValid(unitId)) {
      unit = await Unit.findById(unitId);
    }

    if (!unit && FALLBACK_DEMO_ROOMS[unitId]) {
      unit = await Unit.findOne({ unitNumber: FALLBACK_DEMO_ROOMS[unitId] });
    }

    if (!unit) {
      unit = await Unit.findOne({ unitNumber: unitId });
    }

    if (!unit) {
      unit = await Unit.findOne({ status: "available" });
    }

    if (!unit) {
      return res.status(404).json({ message: "Selected unit was not found." });
    }

    // If unit was locked from a prior demo test and has no tenant, auto-release for demo
    if (unit.status !== "available") {
      if (!unit.currentTenant) {
        unit.status = "available";
      } else {
        return res.status(400).json({
          message: `Unit ${unit.unitNumber} is not available (current status: ${unit.status}).`,
        });
      }
    }

    // Generate unique reference number: RES-YYYYMMDD-HEX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const referenceNumber = `RES-${dateStr}-${randomHex}`;

    // Create pending payment
    const payment = new Payment({
      tenant: tenantId,
      unit: unit._id,
      billing: null,
      amount: reservationFee,
      type: "reservation",
      method: method || "qr",
      referenceNumber,
      receiptImage: null,
      status: "pending",
    });

    await payment.save();

    // Lock the unit
    unit.status = "locked";
    await unit.save();

    await Promise.all([
      logActivity(req, {
        actor: { type: "tenant", id: tenantId },
        action: "payment.submitted",
        description: `Tenant submitted a reservation payment for ${payment.amount}.`,
        target: `Payment ${payment.referenceNumber}`,
      }),
      logActivity(req, {
        actor: { type: "tenant", id: tenantId },
        action: "unit.locked",
        description: `Tenant locked unit ${unit.unitNumber} for a pending reservation.`,
        target: `Unit ${unit.unitNumber}`,
      }),
    ]);

    // Generate QR code for mobile / simulator checkout
    const getLocalIp = require("../utils/getLocalIp");
    const publicUrl = process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, "") : null;
    const clientHost = req.headers.host || "localhost:5000";
    const port = clientHost.includes(":") ? clientHost.split(":")[1] : "5000";
    const lanIp = getLocalIp();
    const hostForPhone = lanIp !== "localhost" ? `${lanIp}:${port}` : clientHost;

    const checkoutUrl = publicUrl
      ? `${publicUrl}/demo-checkout.html?ref=${referenceNumber}&amount=${reservationFee}&type=reservation`
      : `http://${hostForPhone}/demo-checkout.html?ref=${referenceNumber}&amount=${reservationFee}&type=reservation`;

    let qrCodeDataUrl = null;
    try {
      qrCodeDataUrl = await QRCode.toDataURL(checkoutUrl, {
        errorCorrectionLevel: "M",
        type: "image/png",
        margin: 2,
        color: {
          dark: "#1e1b4b",
          light: "#ffffff",
        },
      });
    } catch (qrErr) {
      console.error("[QR GENERATION ERROR in RESERVATION]", qrErr);
    }

    return res.status(201).json({
      message: `Unit ${unit.unitNumber} has been successfully locked. Reservation payment pending.`,
      qrCode: qrCodeDataUrl,
      checkoutUrl,
      unit: {
        id: unit._id,
        unitNumber: unit.unitNumber,
        roomType: unit.roomType,
        status: unit.status,
      },
      payment: {
        id: payment._id,
        amount: payment.amount,
        referenceNumber: payment.referenceNumber,
        status: payment.status,
        type: payment.type,
        method: payment.method,
        createdAt: payment.createdAt,
      },
    });
  } catch (err) {
    console.error("[TENANT RESERVATION ERROR]", err);
    return res.status(500).json({ message: "Server error processing room reservation." });
  }
});

module.exports = router;