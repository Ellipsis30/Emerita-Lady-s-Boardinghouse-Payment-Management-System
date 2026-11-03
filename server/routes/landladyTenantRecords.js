// server/routes/landladyTenantRecords.js
// L-017 | Landlady manages tenant records, unit assignments, stay/payment history.
//
// Mounted at: /api/landlady/tenants  (same base as L-008's landladyTenants.js,
// registered AFTER it). L-008 already owns GET / (the tenant list + billing
// status), so this file does NOT re-implement the list. It reuses
// getBillingStatus() exported from landladyTenants.js and adds:
//
//   GET    /:id              Full record: profile, unit, lease dates, stay + payment history
//   PATCH  /:id              Edit contact details
//   PATCH  /:id/deactivate   Deactivate (optionally ending the stay and freeing the unit)
//   PATCH  /:id/reactivate   Reactivate a deactivated record
//   PUT    /:id/unit         Assign OR move a tenant to a unit (one active tenant per unit)

const express = require("express");
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const Lease = require("../models/Lease");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const authLandlady = require("../middleware/authLandlady");
const logActivity = require("../utils/logActivity");
const { getBillingStatus } = require("./landladyTenants");

const router = express.Router();

const TENANT_FIELDS =
  "firstName lastName email phone isActive deactivatedAt deactivationReason createdAt";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+()\-\s]{7,20}$/;
const MAX_NAME_LENGTH = 60;
const MAX_REASON_LENGTH = 300;
const OPEN_LEASE_STATUSES = ["active", "pending"];

// ── Helpers ──────────────────────────────────────────────────────────────────
function isBlank(value) {
  return value === undefined || value === null || value === "";
}

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function serializeTenant(tenant) {
  return {
    id: tenant._id,
    firstName: tenant.firstName,
    lastName: tenant.lastName,
    name: `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim(),
    email: tenant.email,
    phone: tenant.phone || null,
    isActive: tenant.isActive !== false,
    deactivatedAt: tenant.deactivatedAt || null,
    deactivationReason: tenant.deactivationReason || null,
    registeredAt: tenant.createdAt,
  };
}

function serializeLease(lease) {
  return {
    id: lease._id,
    unit: lease.unit && lease.unit.unitNumber
      ? { id: lease.unit._id, unitNumber: lease.unit.unitNumber, roomType: lease.unit.roomType }
      : null,
    startDate: lease.startDate,
    endDate: lease.endDate,
    monthlyRent: lease.monthlyRent,
    deposit: lease.deposit,
    status: lease.status,
  };
}

// Base charges only (rent + utilities + appliance fees); penalties are not included.
function billTotal(bill) {
  const sum = (items) => (items || []).reduce((total, item) => total + (item.amount || 0), 0);
  return (bill.rentAmount || 0) + sum(bill.utilityCharges) + sum(bill.applianceFees);
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/tenants/:id
// ─────────────────────────────────────────────────────────────────────────────
router.get("/:id", authLandlady, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid tenant id." });
    }

    const tenant = await Tenant.findById(id).select(TENANT_FIELDS).lean();
    if (!tenant) return res.status(404).json({ message: "Tenant not found." });

    const [unit, leases, bills, payments, totals] = await Promise.all([
      Unit.findOne({ currentTenant: id }).select("unitNumber roomType floor monthlyRent status").lean(),
      Lease.find({ tenant: id }).populate("unit", "unitNumber roomType").sort({ startDate: -1 }).lean(),
      Billing.find({ tenant: id }).sort({ billingMonth: -1 }).limit(24).lean(),
      Payment.find({ tenant: id }).sort({ createdAt: -1 }).limit(100).lean(),
      Payment.aggregate([
        { $match: { tenant: new mongoose.Types.ObjectId(id), status: "approved" } },
        { $group: { _id: "$type", total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ]),
    ]);

    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

    const approvedTotals = {};
    for (const row of totals) approvedTotals[row._id] = { total: row.total, count: row.count };

    const currentLease =
      leases.find((lease) => lease.status === "active") ||
      leases.find((lease) => lease.status === "pending") ||
      null;

    return res.status(200).json({
      tenant: serializeTenant(tenant),
      currentUnit: unit
        ? {
            id: unit._id,
            unitNumber: unit.unitNumber,
            roomType: unit.roomType,
            floor: unit.floor,
            monthlyRent: unit.monthlyRent,
          }
        : null,
      currentLease: currentLease ? serializeLease(currentLease) : null,
      stayHistory: leases.map(serializeLease),
      billing: bills.map((bill) => ({
        id: bill._id,
        billingMonth: bill.billingMonth,
        dueDate: bill.dueDate,
        status: getBillingStatus(bill, todayUtc),
        amount: billTotal(bill),
      })),
      payments: payments.map((payment) => ({
        id: payment._id,
        type: payment.type,
        method: payment.method,
        amount: payment.amount,
        status: payment.status,
        referenceNumber: payment.referenceNumber,
        createdAt: payment.createdAt,
      })),
      approvedTotals,
    });
  } catch (err) {
    console.error("[LANDLADY TENANT RECORD ERROR]", err);
    return res.status(500).json({ message: "Could not load the tenant record." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/landlady/tenants/:id
// Body: any of { firstName, lastName, email, phone }
// ─────────────────────────────────────────────────────────────────────────────
router.patch("/:id", authLandlady, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid tenant id." });
    }

    const body = req.body || {};
    const updates = {};

    for (const [field, label] of [["firstName", "First name"], ["lastName", "Last name"]]) {
      if (body[field] === undefined) continue;
      const value = typeof body[field] === "string" ? body[field].trim() : "";
      if (!value || value.length > MAX_NAME_LENGTH) {
        return res
          .status(400)
          .json({ message: `${label} is required and must be ${MAX_NAME_LENGTH} characters or fewer.` });
      }
      updates[field] = value;
    }

    if (body.email !== undefined) {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ message: "Enter a valid email address." });
      }
      updates.email = email;
    }

    if (body.phone !== undefined) {
      const phone = typeof body.phone === "string" ? body.phone.trim() : "";
      if (phone && !PHONE_PATTERN.test(phone)) {
        return res.status(400).json({ message: "Enter a valid phone number." });
      }
      updates.phone = phone || null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No editable fields were provided." });
    }

    if (updates.email) {
      const taken = await Tenant.exists({ email: updates.email, _id: { $ne: id } });
      if (taken) {
        return res.status(409).json({ message: "Another tenant already uses that email address." });
      }
    }

    const tenant = await Tenant.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select(TENANT_FIELDS)
      .lean();

    if (!tenant) return res.status(404).json({ message: "Tenant not found." });

    return res.status(200).json({ message: "Tenant record updated.", tenant: serializeTenant(tenant) });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Another tenant already uses that email or phone." });
    }
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: err.message });
    }
    console.error("[LANDLADY TENANT EDIT ERROR]", err);
    return res.status(500).json({ message: "Could not update the tenant record." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/landlady/tenants/:id/deactivate
// Body: { reason?, releaseUnit? }
// A tenant who still holds a unit or an active/pending lease can only be
// deactivated with releaseUnit: true, which ends the lease(s) (status
// "terminated") and frees the unit.
// ─────────────────────────────────────────────────────────────────────────────
router.patch("/:id/deactivate", authLandlady, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid tenant id." });
    }

    const body = req.body || {};
    let reason = "";
    if (!isBlank(body.reason)) {
      if (typeof body.reason !== "string" || body.reason.trim().length > MAX_REASON_LENGTH) {
        return res
          .status(400)
          .json({ message: `Reason must be text of ${MAX_REASON_LENGTH} characters or fewer.` });
      }
      reason = body.reason.trim();
    }
    const releaseUnit = body.releaseUnit === true;

    const tenant = await Tenant.findById(id).select("isActive").lean();
    if (!tenant) return res.status(404).json({ message: "Tenant not found." });
    if (tenant.isActive === false) {
      return res.status(409).json({ message: "This tenant is already deactivated." });
    }

    const [unit, openLeases, unpaidBills] = await Promise.all([
      Unit.findOne({ currentTenant: id }).select("unitNumber").lean(),
      Lease.find({ tenant: id, status: { $in: OPEN_LEASE_STATUSES } }).select("_id").lean(),
      Billing.countDocuments({ tenant: id, status: { $in: ["unpaid", "overdue"] } }),
    ]);

    if ((unit || openLeases.length > 0) && !releaseUnit) {
      return res.status(409).json({
        message:
          "This tenant still has a unit or an open lease. Send releaseUnit: true to end the stay and free the unit.",
        requiresReleaseUnit: true,
        unitNumber: unit ? unit.unitNumber : null,
      });
    }

    const updated = await Tenant.findOneAndUpdate(
      { _id: id, isActive: { $ne: false } },
      { $set: { isActive: false, deactivatedAt: new Date(), deactivationReason: reason } },
      { new: true }
    )
      .select(TENANT_FIELDS)
      .lean();

    if (!updated) {
      return res.status(409).json({ message: "This tenant was just updated. Refresh and try again." });
    }

    if (openLeases.length > 0) {
      await Lease.updateMany(
        { _id: { $in: openLeases.map((lease) => lease._id) } },
        { $set: { status: "terminated" } }
      );
    }
    if (unit) {
      await Unit.updateOne(
        { _id: unit._id, currentTenant: id },
        { $set: { currentTenant: null, status: "available" } }
      );
    }

    logActivity(req, {
      actor:       { type: "landlady", id: req.landlady.id },
      action:      "tenant_deactivated",
      description: `Tenant deactivated.${reason ? ' Reason: ' + reason : ''}`,
      target:      String(id),
    }).catch(() => {});

    return res.status(200).json({
      message: "Tenant deactivated.",
      tenant: serializeTenant(updated),
      releasedUnit: unit ? unit.unitNumber : null,
      unpaidBills,
      warning: unpaidBills > 0 ? `This tenant still has ${unpaidBills} unpaid bill(s).` : undefined,
    });
  } catch (err) {
    console.error("[LANDLADY TENANT DEACTIVATE ERROR]", err);
    return res.status(500).json({ message: "Could not deactivate the tenant." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/landlady/tenants/:id/reactivate
// ─────────────────────────────────────────────────────────────────────────────
router.patch("/:id/reactivate", authLandlady, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid tenant id." });
    }

    const updated = await Tenant.findOneAndUpdate(
      { _id: id, isActive: false },
      { $set: { isActive: true, deactivatedAt: null, deactivationReason: "" } },
      { new: true }
    )
      .select(TENANT_FIELDS)
      .lean();

    if (!updated) {
      const exists = await Tenant.exists({ _id: id });
      return exists
        ? res.status(409).json({ message: "This tenant is already active." })
        : res.status(404).json({ message: "Tenant not found." });
    }

    return res.status(200).json({ message: "Tenant reactivated.", tenant: serializeTenant(updated) });
  } catch (err) {
    console.error("[LANDLADY TENANT REACTIVATE ERROR]", err);
    return res.status(500).json({ message: "Could not reactivate the tenant." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/landlady/tenants/:id/unit
// Assign a tenant to a unit, or move a tenant who already has one.
//
// Body: { unitId, startDate?, endDate?, monthlyRent?, deposit? }
//   startDate   defaults to today
//   endDate     required for a first assignment; on a move it defaults to the
//               current lease's end date
//   monthlyRent defaults to the unit's rent
//   deposit     defaults to the current lease's deposit on a move, else 0
//
// Rules:
//   - A unit can only have ONE active tenant (enforced with an atomic update).
//   - Unit must be "available", or "locked" by an APPROVED reservation that
//     belongs to this same tenant (converting a reservation into a lease).
//   - A move creates a new lease, terminates the old one and frees the old unit.
// ─────────────────────────────────────────────────────────────────────────────
router.put("/:id/unit", authLandlady, async (req, res) => {
  try {
    const { id: tenantId } = req.params;
    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ message: "Invalid tenant id." });
    }

    const body = req.body || {};
    if (!mongoose.isValidObjectId(body.unitId)) {
      return res.status(400).json({ message: "A valid unitId is required." });
    }
    const unitId = String(body.unitId);

    const tenant = await Tenant.findById(tenantId).select("isActive").lean();
    if (!tenant) return res.status(404).json({ message: "Tenant not found." });
    if (tenant.isActive === false) {
      return res.status(409).json({ message: "This tenant is deactivated. Reactivate the record first." });
    }

    const [currentUnit, currentLease, targetUnit] = await Promise.all([
      Unit.findOne({ currentTenant: tenantId }).lean(),
      Lease.findOne({ tenant: tenantId, status: { $in: OPEN_LEASE_STATUSES } })
        .sort({ startDate: -1 })
        .lean(),
      Unit.findById(unitId).lean(),
    ]);

    if (!targetUnit) return res.status(404).json({ message: "Unit not found." });

    if (currentUnit && String(currentUnit._id) === unitId) {
      return res.status(409).json({ message: "This tenant is already assigned to that unit." });
    }
    if (targetUnit.currentTenant) {
      return res
        .status(409)
        .json({ message: `Unit ${targetUnit.unitNumber} already has an active tenant.` });
    }
    if (!["available", "locked"].includes(targetUnit.status)) {
      return res
        .status(409)
        .json({ message: `Unit ${targetUnit.unitNumber} is ${targetUnit.status} and cannot be assigned.` });
    }
    if (targetUnit.status === "locked") {
      const hasApprovedReservation = await Payment.exists({
        tenant: tenantId,
        unit: unitId,
        type: "reservation",
        status: "approved",
      });
      if (!hasApprovedReservation) {
        return res.status(409).json({
          message: `Unit ${targetUnit.unitNumber} is locked and this tenant has no approved reservation for it.`,
        });
      }
    }

    // ── Lease terms ──
    const now = new Date();
    let startDate = now;
    if (!isBlank(body.startDate)) {
      startDate = parseDate(body.startDate);
      if (!startDate) return res.status(400).json({ message: "startDate is not a valid date." });
    }

    let endDate = currentLease ? currentLease.endDate : null;
    if (!isBlank(body.endDate)) {
      endDate = parseDate(body.endDate);
      if (!endDate) return res.status(400).json({ message: "endDate is not a valid date." });
    }
    if (!endDate) {
      return res.status(400).json({ message: "endDate is required for a first unit assignment." });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ message: "endDate must be after startDate." });
    }

    const monthlyRent = isBlank(body.monthlyRent) ? targetUnit.monthlyRent : Number(body.monthlyRent);
    if (!Number.isFinite(monthlyRent) || monthlyRent < 0) {
      return res.status(400).json({ message: "monthlyRent must be a number of 0 or more." });
    }

    const deposit = isBlank(body.deposit) ? (currentLease ? currentLease.deposit || 0 : 0) : Number(body.deposit);
    if (!Number.isFinite(deposit) || deposit < 0) {
      return res.status(400).json({ message: "deposit must be a number of 0 or more." });
    }

    // ── Claim the unit atomically: only succeeds if it still has no tenant ──
    const previousStatus = targetUnit.status;
    const claimed = await Unit.findOneAndUpdate(
      { _id: unitId, currentTenant: null, status: previousStatus },
      { $set: { currentTenant: tenantId, status: "occupied" } },
      { new: true }
    ).lean();

    if (!claimed) {
      return res
        .status(409)
        .json({ message: `Unit ${targetUnit.unitNumber} was just taken. Refresh and choose again.` });
    }

    let lease;
    try {
      lease = await Lease.create({
        tenant: tenantId,
        unit: unitId,
        startDate,
        endDate,
        monthlyRent,
        deposit,
        status: startDate <= now ? "active" : "pending",
      });
    } catch (leaseErr) {
      // Undo the claim so the unit is not left occupied without a lease.
      await Unit.updateOne(
        { _id: unitId, currentTenant: tenantId },
        { $set: { currentTenant: null, status: previousStatus } }
      );
      if (leaseErr.name === "ValidationError") {
        return res.status(400).json({ message: leaseErr.message });
      }
      throw leaseErr;
    }

    // ── Move: end the old lease(s) and free the old unit ──
    if (currentLease || currentUnit) {
      await Lease.updateMany(
        { tenant: tenantId, _id: { $ne: lease._id }, status: { $in: OPEN_LEASE_STATUSES } },
        { $set: { status: "terminated" } }
      );
    }
    if (currentUnit) {
      await Unit.updateOne(
        { _id: currentUnit._id, currentTenant: tenantId },
        { $set: { currentTenant: null, status: "available" } }
      );
    }

    logActivity(req, {
      actor:       { type: "landlady", id: req.landlady.id },
      action:      "unit_assigned",
      description: currentUnit
        ? `Tenant moved from unit ${currentUnit.unitNumber} to unit ${claimed.unitNumber}.`
        : `Tenant assigned to unit ${claimed.unitNumber}.`,
      target:      `Tenant: ${tenantId}, Unit: ${claimed.unitNumber}`,
    }).catch(() => {});

    return res.status(200).json({
      message: currentUnit
        ? `Tenant moved from unit ${currentUnit.unitNumber} to unit ${claimed.unitNumber}.`
        : `Tenant assigned to unit ${claimed.unitNumber}.`,
      moved: Boolean(currentUnit),
      previousUnit: currentUnit ? { id: currentUnit._id, unitNumber: currentUnit.unitNumber } : null,
      unit: {
        id: claimed._id,
        unitNumber: claimed.unitNumber,
        roomType: claimed.roomType,
        status: claimed.status,
      },
      lease: serializeLease({ ...lease.toObject(), unit: claimed }),
    });
  } catch (err) {
    console.error("[LANDLADY TENANT UNIT ASSIGN ERROR]", err);
    return res.status(500).json({ message: "Could not assign the unit. Please try again." });
  }
});

module.exports = router;