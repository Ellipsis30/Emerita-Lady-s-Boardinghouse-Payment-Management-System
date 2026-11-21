const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────────────────────
// Lease
// Manages the tenancy contract between a Tenant and an assigned Unit.
// ─────────────────────────────────────────────────────────────────────────────
const leaseSchema = new mongoose.Schema(
  {
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant reference is required"],
    },
    unit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Unit",
      required: [true, "Unit reference is required"],
    },
    startDate: {
      type: Date,
      required: [true, "Contract start date is required"],
    },
    endDate: {
      type: Date,
      required: [true, "Contract end date is required"],
    },
    monthlyRent: {
      type: Number,
      required: [true, "Monthly rent is required"],
      min: [0, "Rent cannot be negative"],
    },
    deposit: {
      type: Number,
      default: 0,
      min: [0, "Deposit cannot be negative"],
    },
    status: {
      type: String,
      enum: {
        values: ["active", "pending", "terminated", "expired"],
        message: "Status must be active, pending, terminated, or expired",
      },
      default: "active",
    },
    terms: {
      type: String,
      trim: true,
      default: "Standard Boarding House Rules apply.",
    },
    // The rent bill this contract period was renewed for, so approving the
    // same bill twice cannot shift the contract again.
    lastRenewedBill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Billing",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Lease", leaseSchema);
