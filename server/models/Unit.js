const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────────────────────
// Unit
// Represents a room or bedspace unit in the boarding house.
// ─────────────────────────────────────────────────────────────────────────────
const unitSchema = new mongoose.Schema(
  {
    unitNumber: {
      type: String,
      required: [true, "Unit number is required"],
      unique: true,
      trim: true,
    },
    roomType: {
      type: String,
      enum: {
        values: ["Single", "Double", "Bedspace", "Deluxe"],
        message: "Room type must be Single, Double, Bedspace, or Deluxe",
      },
      default: "Single",
    },
    monthlyRent: {
      type: Number,
      required: [true, "Monthly rent is required"],
      min: [0, "Rent amount cannot be negative"],
    },
    status: {
      type: String,
      enum: {
        values: ["available", "locked", "occupied", "maintenance"],
        message: "Status must be available, locked, occupied, or maintenance",
      },
      default: "available",
    },
    floor: {
      type: Number,
      default: 1,
      min: [1, "Floor must be at least 1"],
    },
    capacity: {
      type: Number,
      default: 1,
      min: [1, "Capacity must be at least 1"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    currentTenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Unit", unitSchema);
