// server/controllers/landladyReservationsController.js
// L-018 | Landlady views and manages room reservation deposits / holding fees.
//
// Mounted at: /api/landlady/reservations
//
//   GET    /                 List reservation payments (filter by status, search, paginate)
//   GET    /:id              One reservation payment
//   PATCH  /:id/approve      pending  -> approved  (unit stays locked, ready to become a lease)
//   PATCH  /:id/reject       pending  -> rejected  (unit unlocked again)
//   PATCH  /:id/release      approved -> released  (holding fee released, unit unlocked again)
//
// A "reservation" is a Payment with type = "reservation" (created by T-015 in
// tenantReservation.js). Each action body may include { note } (max 300 chars).

const mongoose = require("mongoose");
const Payment = require("../models/Payment");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const Billing = require("../models/Billing");
const Lease = require("../models/Lease");
const Notification = require("../models/Notification");
const logActivity = require("../utils/logActivity");

const ALL_STATUSES = ["pending", "approved", "rejected", "released"];
const STATUS_FILTERS = new Set(["all", ...ALL_STATUSES]);
const MAX_NOTE_LENGTH = 300;
const MAX_SEARCH_LENGTH = 120;

// ── Helpers ──────────────────────────────────────────────────────────────────
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function populateReservation(query) {
  return query
    .populate("tenant", "firstName lastName email")
    .populate("unit", "unitNumber roomType status");
}

function serializeReservation(payment) {
  const tenant = payment.tenant && payment.tenant._id ? payment.tenant : null;
  const unit = payment.unit && payment.unit._id ? payment.unit : null;
  return {
    id: payment._id,
    referenceNumber: payment.referenceNumber,
    amount: payment.amount,
    method: payment.method,
    status: payment.status,
    receiptImage: payment.receiptImage || null,
    createdAt: payment.createdAt,
    reviewedAt: payment.reviewedAt || null,
    reviewNote: payment.reviewNote || null,
    tenant: tenant
      ? {
          id: tenant._id,
          name: `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim(),
          email: tenant.email,
        }
      : null,
    unit: unit
      ? { id: unit._id, unitNumber: unit.unitNumber, roomType: unit.roomType, status: unit.status }
      : null,
  };
}

// Keep the unit locked (idempotent). Used after approval.
async function lockUnit(payment) {
  if (!payment.unit) {
    return { unit: null, note: "No unit is linked to this older reservation record." };
  }
  await Unit.updateOne(
    { _id: payment.unit, currentTenant: null, status: { $in: ["available", "locked"] } },
    { $set: { status: "locked" } }
  );
  const unit = await Unit.findById(payment.unit).select("unitNumber status").lean();
  return { unit: unit ? { unitNumber: unit.unitNumber, status: unit.status } : null };
}

// Unlock the unit after a rejection/release, but only when it is safe:
//   - unit is still "locked" with no tenant (not already converted to a lease)
//   - no other pending/approved reservation is still holding it
async function unlockUnit(payment) {
  if (!payment.unit) {
    return { unit: null, note: "No unit is linked to this older reservation record." };
  }

  const stillHeld = await Payment.exists({
    _id: { $ne: payment._id },
    unit: payment.unit,
    type: "reservation",
    status: { $in: ["pending", "approved"] },
  });

  if (!stillHeld) {
    await Unit.updateOne(
      { _id: payment.unit, status: "locked", currentTenant: null },
      { $set: { status: "available" } }
    );
  }

  const unit = await Unit.findById(payment.unit).select("unitNumber status").lean();
  return {
    unit: unit ? { unitNumber: unit.unitNumber, status: unit.status } : null,
    note: stillHeld ? "Unit stays locked because another reservation is still holding it." : undefined,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/reservations?status=&search=&page=&limit=
// ─────────────────────────────────────────────────────────────────────────────
async function listReservations(req, res) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "all";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

    if (!STATUS_FILTERS.has(status)) {
      return res.status(400).json({ message: "Choose a valid reservation status." });
    }
    if (search.length > MAX_SEARCH_LENGTH) {
      return res
        .status(400)
        .json({ message: `Search text must be ${MAX_SEARCH_LENGTH} characters or fewer.` });
    }

    const filter = { type: "reservation" };
    if (status !== "all") filter.status = status;

    if (search) {
      const pattern = escapeRegex(search);
      const [tenants, units] = await Promise.all([
        Tenant.find({
          $or: [
            { email: { $regex: pattern, $options: "i" } },
            {
              $expr: {
                $regexMatch: {
                  input: {
                    $concat: [{ $ifNull: ["$firstName", ""] }, " ", { $ifNull: ["$lastName", ""] }],
                  },
                  regex: pattern,
                  options: "i",
                },
              },
            },
          ],
        })
          .select("_id")
          .lean(),
        Unit.find({ unitNumber: { $regex: pattern, $options: "i" } }).select("_id").lean(),
      ]);

      filter.$or = [
        { referenceNumber: { $regex: pattern, $options: "i" } },
        { tenant: { $in: tenants.map((tenant) => tenant._id) } },
        { unit: { $in: units.map((unit) => unit._id) } },
      ];
    }

    const [total, payments, countRows] = await Promise.all([
      Payment.countDocuments(filter),
      populateReservation(Payment.find(filter))
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.aggregate([
        { $match: { type: "reservation" } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    // Counts per status for filter tabs (always across all reservations).
    const counts = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0]));
    for (const row of countRows) counts[row._id] = row.count;

    return res.status(200).json({
      total,
      page,
      limit,
      counts,
      reservations: payments.map(serializeReservation),
    });
  } catch (err) {
    console.error("[LANDLADY RESERVATION LIST ERROR]", err);
    return res.status(500).json({ message: "Could not load reservations. Please try again." });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/reservations/:id
// ─────────────────────────────────────────────────────────────────────────────
async function getReservation(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid reservation id." });
    }

    const payment = await populateReservation(Payment.findOne({ _id: id, type: "reservation" })).lean();
    if (!payment) return res.status(404).json({ message: "Reservation not found." });

    return res.status(200).json({ reservation: serializeReservation(payment) });
  } catch (err) {
    console.error("[LANDLADY RESERVATION VIEW ERROR]", err);
    return res.status(500).json({ message: "Could not load the reservation." });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// approve / reject / release share one flow:
//   1. validate id + optional note
//   2. make sure the reservation is in the right starting status
//   3. move it to the new status with a conditional update (no double-actions)
//   4. adjust the unit lock
// ─────────────────────────────────────────────────────────────────────────────
function reviewAction(action, { from, to, past }) {
  return async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: "Invalid reservation id." });
      }

      const body = req.body || {};
      let note = "";
      if (body.note !== undefined && body.note !== null && body.note !== "") {
        if (typeof body.note !== "string" || body.note.trim().length > MAX_NOTE_LENGTH) {
          return res
            .status(400)
            .json({ message: `Note must be text of ${MAX_NOTE_LENGTH} characters or fewer.` });
        }
        note = body.note.trim();
      }

      const existing = await Payment.findOne({ _id: id, type: "reservation" })
        .select("status unit")
        .lean();
      if (!existing) return res.status(404).json({ message: "Reservation not found." });

      if (existing.status !== from) {
        return res.status(409).json({
          message: `Cannot ${action} this reservation: its status is "${existing.status}" (must be "${from}").`,
        });
      }

      // Approving only makes sense if the unit can still be held.
      if (action === "approve" && existing.unit) {
        const unit = await Unit.findById(existing.unit).select("unitNumber status currentTenant").lean();
        if (unit && (unit.currentTenant || !["available", "locked"].includes(unit.status))) {
          return res.status(409).json({
            message: `Unit ${unit.unitNumber} is ${unit.status} and can no longer be held for this reservation.`,
          });
        }
      }

      const payment = await Payment.findOneAndUpdate(
        { _id: id, type: "reservation", status: from },
        { $set: { status: to, reviewedBy: req.landlady.id, reviewedAt: new Date(), reviewNote: note } },
        { new: true }
      ).lean();

      if (!payment) {
        return res
          .status(409)
          .json({ message: "This reservation was just updated by someone else. Refresh and try again." });
      }

      const unitResult = action === "approve" ? await lockUnit(payment) : await unlockUnit(payment);
      const populated = await populateReservation(Payment.findById(id)).lean();

      // ── AUTO-ASSIGN: on approval, assign the reserved unit to the tenant ──────
      if (action === "approve" && payment.unit && populated?.tenant) {
        try {
          const tenantId = populated.tenant._id;
          const unitId = String(payment.unit);
          const now = new Date();

          // Claim the unit atomically (set currentTenant + mark occupied)
          const claimed = await Unit.findOneAndUpdate(
            { _id: unitId, currentTenant: null, status: { $in: ["available", "locked"] } },
            { $set: { currentTenant: tenantId, status: "occupied" } },
            { new: true }
          ).lean();

          if (claimed) {
            // Default lease: start today, end 1 year from today (landlady can adjust later)
            const startDate = now;
            const endDate = new Date(Date.UTC(now.getFullYear() + 1, now.getMonth(), now.getDate()));
            const monthlyRent = claimed.monthlyRent || 1100;
            const depositAmount = payment.amount || 0; // reservation fee becomes deposit

            // Terminate any existing open leases for this tenant
            await Lease.updateMany(
              { tenant: tenantId, status: { $in: ["active", "pending"] } },
              { $set: { status: "terminated" } }
            );

            // Free any old unit this tenant was assigned to
            await Unit.updateOne(
              { currentTenant: tenantId, _id: { $ne: unitId } },
              { $set: { currentTenant: null, status: "available" } }
            );

            // Create the new lease
            await Lease.create({
              tenant: tenantId,
              unit: unitId,
              startDate,
              endDate,
              monthlyRent,
              deposit: depositAmount,
              status: "active",
              terms: "Standard Boarding House Rules apply.",
            });

            // Sync billing record for this month
            const billingMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
            const dueDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 25));
            let bill = await Billing.findOne({ tenant: tenantId, billingMonth });
            if (!bill) {
              await Billing.create({
                tenant: tenantId,
                billingMonth,
                rentAmount: monthlyRent,
                utilityCharges: [],
                applianceFees: [],
                dueDate,
                gracePeriodDays: 5,
                penaltyPerDay: 20,
                status: "unpaid",
                reviewStatus: "draft",
              });
            } else if (bill.reviewStatus === "draft") {
              bill.rentAmount = monthlyRent;
              await bill.save();
            }

            console.log(`[RESERVATION APPROVE] Auto-assigned unit ${claimed.unitNumber} to tenant ${tenantId}`);

            // Notify tenant that their room has been assigned
            Notification.create({
              tenant: tenantId,
              type: "announcement",
              title: "Room assigned",
              message: `Room ${claimed.unitNumber} has been assigned to you. Your lease starts today. Welcome!`,
              sentBy: req.landlady.id,
            }).catch((err) => console.error("[UNIT ASSIGN NOTIFICATION ERROR]", err.message));

          } else {
            console.warn(`[RESERVATION APPROVE] Unit ${unitId} could not be auto-assigned (already occupied?)`);

            // Notify tenant that manual assignment is needed
            Notification.create({
              tenant: tenantId,
              type: "announcement",
              title: "Room assignment pending",
              message: `Your reservation was approved, but your room could not be automatically assigned because it may already be occupied. The landlady will assign your room shortly.`,
              sentBy: req.landlady.id,
            }).catch((err) => console.error("[UNIT ASSIGN PENDING NOTIFICATION ERROR]", err.message));
          }
        } catch (assignErr) {
          console.error("[RESERVATION APPROVE AUTO-ASSIGN ERROR]", assignErr.message);
          // Non-fatal: reservation is still approved, landlady can assign manually
        }
      }

      // Tell the tenant what happened, so a rejected room does not just reappear.
      const room = populated?.unit?.unitNumber || "your room";
      const noteText = note ? ` Note from the landlady: ${note}` : "";
      const notice = {
        approve: {
          title: "Reservation approved",
          message: `Your reservation for ${room} was approved and the room has been assigned to you.${noteText}`,
        },
        reject: {
          title: "Reservation rejected",
          message: `Your reservation for ${room} was rejected.${noteText} The room is available again.`,
        },
        release: {
          title: "Reservation released",
          message: `Your reservation for ${room} was released.${noteText}`,
        },
      }[action];

      if (notice && populated?.tenant) {
        Notification.create({
          tenant: populated.tenant._id,
          type: "reservation",
          title: notice.title,
          message: notice.message,
          sentBy: req.landlady.id,
        }).catch((err) => console.error("[TENANT RESERVATION NOTICE ERROR]", err.message));
      }

      logActivity(req, {
        actor:       { type: "landlady", id: req.landlady.id },
        action:      `payment_${action}d`,
        description: `Landlady ${past} reservation payment.`,
        target:      id,
      }).catch(() => {});

      return res.status(200).json({
        message: `Reservation ${past}.`,
        reservation: serializeReservation(populated),
        unit: unitResult.unit,
        note: unitResult.note,
      });
    } catch (err) {
      console.error(`[LANDLADY RESERVATION ${action.toUpperCase()} ERROR]`, err);
      return res.status(500).json({ message: `Could not ${action} the reservation. Please try again.` });
    }
  };
}

const approveReservation = reviewAction("approve", { from: "pending", to: "approved", past: "approved" });
const rejectReservation = reviewAction("reject", { from: "pending", to: "rejected", past: "rejected" });
const releaseReservation = reviewAction("release", { from: "approved", to: "released", past: "released" });

module.exports = {
  listReservations,
  getReservation,
  approveReservation,
  rejectReservation,
  releaseReservation,
};
