const express = require("express");
const crypto = require("crypto");
const authTenant = require("../middleware/authTenant");
const Unit = require("../models/Unit");
const Payment = require("../models/Payment");
const logActivity = require("../utils/logActivity");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// T-015 | GET /api/tenant/reservation/units
// Lists available units that can be reserved.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/units", authTenant, async (req, res) => {
  try {
    const units = await Unit.find({ status: "available" }).sort({ unitNumber: 1 });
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

router.post("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { unitId, method = "qr" } = req.body;

    if (!unitId) {
      return res.status(400).json({ message: "Unit ID is required for reservation." });
    }

    // Reservation fee is strictly locked to admin config — client input is ignored
    const reservationFee = PAYMENT_TYPES.reservation?.amount || 500;

    // Find the unit
    const unit = await Unit.findById(unitId);
    if (!unit) {
      return res.status(404).json({ message: "Selected unit was not found." });
    }

    if (unit.status !== "available") {
      return res.status(400).json({
        message: `Unit ${unit.unitNumber} is not available (current status: ${unit.status}).`,
      });
    }

    // Generate unique reference number: RES-YYYYMMDD-HEX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const referenceNumber = `RES-${dateStr}-${randomHex}`;

    // Create pending payment
    const payment = new Payment({
      tenant: tenantId,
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

    return res.status(201).json({
      message: `Unit ${unit.unitNumber} has been successfully locked. Reservation payment pending.`,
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
