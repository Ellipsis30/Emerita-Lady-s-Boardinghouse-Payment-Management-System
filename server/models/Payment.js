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
        values: ["qr", "cash", "bank", "stripe"],
        message: "Payment method must be qr, cash, bank, or stripe",
      },
      required: [true, "Payment method is required"],
    },

    // External API: Stripe Checkout Session tracking
    stripeSessionId: {
      type: String,
      default: null,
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
        values: ["pending", "approved", "rejected", "released"],
        message: "Status must be pending, approved, rejected, or released",
      },
      default: "pending",
    },

    // L-018: unit held by a reservation payment (null for non-reservation payments)
    unit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Unit",
      default: null,
    },

    // L-018: landlady review details (approve / reject / release)
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Landlady",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true, // provides createdAt and updatedAt
  }
);

module.exports = mongoose.model("Payment", paymentSchema);
