const crypto = require("crypto");
const Unit = require("../models/Unit");
const Payment = require("../models/Payment");
const Lease = require("../models/Lease");
const Billing = require("../models/Billing");
const logActivity = require("../utils/logActivity");
const { notifyAdmin, tenantDisplayName } = require("../utils/notifyAdmin");
const PAYMENT_TYPES = require("../config/paymentTypes");
const mongoose = require("mongoose");

// A tenant is already boarding once a room is assigned, whether through a
// lease or a unit's currentTenant. Those tenants must not pay the reservation
// fee again — they ask for a reassignment instead.
async function findAssignedRoom(tenantId) {
  const lease = await Lease.findOne({
    tenant: tenantId,
    status: { $in: ["active", "pending"] },
  })
    .populate("unit")
    .sort({ createdAt: -1 });

  if (lease?.unit) return lease.unit;
  return Unit.findOne({ currentTenant: tenantId });
}

exports.getUnits = async (req, res) => {
  try {
    const units = await Unit.find({ status: "available" }).sort({ unitNumber: 1 });
    return res.status(200).json(units);
  } catch (err) {
    console.error("[RESERVATION UNITS ERROR]", err);
    return res.status(500).json({ message: "Server error loading available units." });
  }
};

exports.createReservation = async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { unitId, method = "qr" } = req.body;

    if (!unitId) {
      return res.status(400).json({ message: "Unit ID is required for reservation." });
    }

    const assignedRoom = await findAssignedRoom(tenantId);
    if (assignedRoom) {
      return res.status(400).json({
        message: `You already have an assigned room (${assignedRoom.unitNumber}). Use "Send reassignment notice" instead of paying the reservation fee again.`,
      });
    }

    // Reservation fee is strictly locked to admin config — client input is ignored
    const reservationFee = PAYMENT_TYPES.reservation?.amount || 500;

    // Find the unit by ID or unitNumber
    let unit = null;
    if (mongoose.Types.ObjectId.isValid(unitId)) {
      unit = await Unit.findById(unitId);
    }

    if (!unit) {
      unit = await Unit.findOne({ unitNumber: unitId });
    }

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

    // Initialize or update draft billing record so the landlady can view & configure fees in Tenant Billing
    try {
      const now = new Date();
      const billingMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
      const dueDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 25));

      let bill = await Billing.findOne({ tenant: tenantId, billingMonth });
      if (!bill) {
        await Billing.create({
          tenant: tenantId,
          billingMonth,
          rentAmount: unit.monthlyRent || 1100,
          utilityCharges: [],
          applianceFees: [],
          dueDate,
          gracePeriodDays: 5,
          penaltyPerDay: 20,
          status: "unpaid",
          reviewStatus: "draft",
        });
      } else if (bill.reviewStatus === "draft") {
        bill.rentAmount = unit.monthlyRent || bill.rentAmount;
        await bill.save();
      }
    } catch (billInitErr) {
      console.error("[RESERVATION BILLING INIT ERROR]", billInitErr.message);
    }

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

    // The tenant pays the reservation fee by scanning the landlady's uploaded
    // GCash/Maya QR and uploading the receipt in Pay Now.
    notifyAdmin({
      type: "reservation",
      title: "New room reservation",
      message: `${await tenantDisplayName(tenantId)} reserved Room ${unit.unitNumber} (${referenceNumber}).`,
      link: "/admin/dashboard#reservations",
      refId: referenceNumber,
    });

    return res.status(201).json({
      message: `Unit ${unit.unitNumber} has been successfully locked. Pay the reservation fee via the landlady's GCash/Maya QR and upload your receipt in Pay Now.`,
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
};

// ─────────────────────────────────────────────────────────────────────────────
// T-016 | POST /api/tenant/reservation/reassign-notice
// A boarding tenant asks the landlady for a room reassignment. No payment is
// created — this only lands in the admin notification bell.
// ─────────────────────────────────────────────────────────────────────────────
exports.sendReassignNotice = async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const room = await findAssignedRoom(tenantId);

    if (!room) {
      return res.status(400).json({
        message: "You do not have an assigned room yet. Pay the reservation fee to reserve one.",
      });
    }

    const name = await tenantDisplayName(tenantId);
    const roomLabel = room.unitNumber || "their room";

    await Promise.all([
      logActivity(req, {
        actor: { type: "tenant", id: tenantId },
        action: "room.reassign_requested",
        description: `Tenant requested a room reassignment from ${roomLabel}.`,
        target: roomLabel,
      }),
      notifyAdmin({
        type: "reassign",
        title: "Room reassignment request",
        message: `${name} (${roomLabel}) sent a notice asking for a room reassignment.`,
        link: "/admin/tenants",
        refId: String(tenantId),
      }),
    ]);

    return res.status(201).json({
      message: "Your reassignment notice was sent to the landlady.",
    });
  } catch (err) {
    console.error("[TENANT REASSIGN NOTICE ERROR]", err);
    return res.status(500).json({ message: "Server error sending the reassignment notice." });
  }
};
