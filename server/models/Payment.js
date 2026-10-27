const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────────────────────
// Payment
// Records rent, reservation, and utility payments made by tenants.
// ─────────────────────────────────────────────────────────────────────────────
const paymentSchema = new mongoose.Schema(
  {
    // Tenant reference
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant reference is required"],
    },

    // Associated billing record (optional / nullable for room reservations)
    billing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Billing",
      default: null,
    },

    // Payment amount
    amount: {
      type: Number,
      required: [true, "Payment amount is required"],
      min: [0, "Amount cannot be negative"],
    },

    penaltyAmount: {
      type: Number,
      min: [0, "Penalty amount cannot be negative"],
      default: undefined,
    },

    // Payment category
    type: {
      type: String,
      enum: {
        values: ["rent", "reservation", "other"],
        message: "Payment type must be rent, reservation, or other",
      },
      required: [true, "Payment type is required"],
    },

    // Payment channel/method
    method: {
      type: String,
      enum: {
        values: ["qr", "cash", "bank"],
        message: "Payment method must be qr, cash, or bank",
      },
      required: [true, "Payment method is required"],
    },

    // Unique reference number for audit and tracking
    referenceNumber: {
      type: String,
      required: [true, "Reference number is required"],
      unique: true,
      trim: true,
    },

    // Optional receipt image link / upload path
    receiptImage: {
      type: String,
      default: null,
    },

    // Payment approval status
    status: {
      type: String,
      enum: {
        values: ["pending", "approved", "rejected"],
        message: "Status must be pending, approved, or rejected",
      },
      default: "pending",
    },
  },
  {
    timestamps: true, // provides createdAt and updatedAt
  }
);

module.exports = mongoose.model("Payment", paymentSchema);
