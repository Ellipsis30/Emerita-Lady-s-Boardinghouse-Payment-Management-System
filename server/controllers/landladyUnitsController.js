// ============================================================
// server/controllers/landladyUnitsController.js
// ── ROOMS / UNITS ───────────────────────────────────────────
//
// GET    /api/landlady/units       List rooms
// POST   /api/landlady/units       Add a room
// PATCH  /api/landlady/units/:id   Edit a room
// DELETE /api/landlady/units/:id   Delete a room (no tenant, no lease history)
//
// Rooms are no longer a fixed seed list: the owner/admin adds them
// as the boarding house expands.
// ============================================================

const mongoose = require("mongoose");
const Unit = require("../models/Unit");
const Lease = require("../models/Lease");
const logActivity = require("../utils/logActivity");

const ROOM_TYPES = ["Single", "Double", "Bedspace", "Deluxe"];
const EDITABLE_STATUSES = ["available", "locked", "maintenance"];

function shape(unit) {
  const tenant = unit.currentTenant;
  return {
    id: unit._id,
    unitNumber: unit.unitNumber,
    roomType: unit.roomType,
    monthlyRent: unit.monthlyRent,
    status: unit.status,
    floor: unit.floor,
    capacity: unit.capacity,
    description: unit.description,
    currentTenant:
      tenant && tenant._id
        ? { id: tenant._id, name: `${tenant.firstName} ${tenant.lastName}`.trim() }
        : null,
  };
}

function audit(req, action, description, target) {
  return logActivity(req, {
    actor: { type: "landlady", id: req.landlady.id },
    action,
    description,
    target,
  });
}

function toInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) ? n : fallback;
}

// Reads and validates the room fields from a request body.
// `partial` skips fields that were not sent (used by PATCH).
function readFields(body, partial) {
  const out = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (!partial || has("unitNumber")) {
    const unitNumber = typeof body.unitNumber === "string" ? body.unitNumber.trim() : "";
    if (!unitNumber) return { error: "Room number is required." };
    if (unitNumber.length > 20) return { error: "Room number must be 20 characters or fewer." };
    out.unitNumber = unitNumber;
  }

  if (!partial || has("roomType")) {
    const roomType = body.roomType || "Single";
    if (!ROOM_TYPES.includes(roomType)) return { error: "Choose a valid room type." };
    out.roomType = roomType;
  }

  if (!partial || has("monthlyRent")) {
    if (body.monthlyRent === "" || body.monthlyRent == null) {
      return { error: "Monthly rent is required." };
    }
    const rent = Number(body.monthlyRent);
    if (!Number.isFinite(rent) || rent < 0) return { error: "Monthly rent must be 0 or more." };
    out.monthlyRent = rent;
  }

  if (!partial || has("floor")) {
    const floor = toInt(body.floor, 1);
    if (floor < 1) return { error: "Floor must be at least 1." };
    out.floor = floor;
  }

  if (!partial || has("capacity")) {
    const capacity = toInt(body.capacity, 1);
    if (capacity < 1) return { error: "Capacity must be at least 1." };
    out.capacity = capacity;
  }

  if (!partial || has("description")) {
    out.description = typeof body.description === "string" ? body.description.trim().slice(0, 300) : "";
  }

  return { fields: out };
}

exports.listUnits = async (req, res) => {
  try {
    const units = await Unit.find()
      .populate("currentTenant", "firstName lastName")
      .sort({ floor: 1, unitNumber: 1 })
      .lean();

    return res.json({
      units: units.map(shape),
      roomTypes: ROOM_TYPES,
      statuses: ["available", "locked", "occupied", "maintenance"],
    });
  } catch (err) {
    console.error("[UNITS LIST ERROR]", err);
    return res.status(500).json({ message: "Could not load rooms." });
  }
};

exports.createUnit = async (req, res) => {
  const body = req.body || {};
  const { fields, error } = readFields(body, false);
  if (error) return res.status(400).json({ message: error });

  const status = body.status || "available";
  if (!EDITABLE_STATUSES.includes(status)) {
    return res.status(400).json({ message: "A new room can be available, locked, or under maintenance." });
  }

  try {
    const unit = await Unit.create({ ...fields, status, currentTenant: null });
    await audit(req, "unit.created", `Added room ${unit.unitNumber}.`, unit.unitNumber);
    return res.status(201).json({ message: `Room ${unit.unitNumber} added.`, unit: shape(unit) });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: "That room number already exists." });
    }
    if (err && err.name === "ValidationError") {
      return res.status(400).json({ message: Object.values(err.errors)[0].message });
    }
    console.error("[UNITS CREATE ERROR]", err);
    return res.status(500).json({ message: "Could not add the room." });
  }
};

exports.updateUnit = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "Room not found." });
  }

  const body = req.body || {};
  const { fields, error } = readFields(body, true);
  if (error) return res.status(400).json({ message: error });

  try {
    const unit = await Unit.findById(req.params.id);
    if (!unit) return res.status(404).json({ message: "Room not found." });

    if (Object.prototype.hasOwnProperty.call(body, "status")) {
      const status = body.status;
      if (!["available", "locked", "occupied", "maintenance"].includes(status)) {
        return res.status(400).json({ message: "Choose a valid room status." });
      }
      if (unit.currentTenant && status !== "occupied") {
        return res.status(409).json({ message: "Move the current tenant out before changing this room's status." });
      }
      if (!unit.currentTenant && status === "occupied") {
        return res.status(409).json({ message: "Assign a tenant to the room instead of setting it occupied manually." });
      }
      fields.status = status;
    }

    Object.assign(unit, fields);
    await unit.save();
    await unit.populate("currentTenant", "firstName lastName");

    await audit(req, "unit.updated", `Updated room ${unit.unitNumber}.`, unit.unitNumber);
    return res.json({ message: `Room ${unit.unitNumber} updated.`, unit: shape(unit) });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: "That room number already exists." });
    }
    if (err && err.name === "ValidationError") {
      return res.status(400).json({ message: Object.values(err.errors)[0].message });
    }
    console.error("[UNITS UPDATE ERROR]", err);
    return res.status(500).json({ message: "Could not update the room." });
  }
};

exports.deleteUnit = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "Room not found." });
  }

  try {
    const unit = await Unit.findById(req.params.id).lean();
    if (!unit) return res.status(404).json({ message: "Room not found." });

    if (unit.currentTenant || unit.status === "occupied") {
      return res.status(409).json({ message: "Move the tenant out before deleting this room." });
    }
    if (await Lease.exists({ unit: unit._id })) {
      return res.status(409).json({
        message: "This room has lease history. Set it to maintenance instead of deleting it.",
      });
    }

    await Unit.deleteOne({ _id: unit._id });
    await audit(req, "unit.deleted", `Deleted room ${unit.unitNumber}.`, unit.unitNumber);
    return res.json({ message: `Room ${unit.unitNumber} deleted.` });
  } catch (err) {
    console.error("[UNITS DELETE ERROR]", err);
    return res.status(500).json({ message: "Could not delete the room." });
  }
};
