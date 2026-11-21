const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────────────────────
// Billing
// One document per tenant per billing month.
// ─────────────────────────────────────────────────────────────────────────────
const billingSchema = new mongoose.Schema(
  {
    // ── Tenant reference ─────────────────────────────────────────────────────
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant reference is required"],
    },

    // ── Period ───────────────────────────────────────────────────────────────
    // Stored as a Date; typically set to the 1st of the billing month.
    billingMonth: {
      type: Date,
      required: [true, "Billing month is required"],
    },

    // ── Charges ──────────────────────────────────────────────────────────────
    rentAmount: {
      type: Number,
      required: [true, "Rent amount is required"],
      min: [0, "Rent amount cannot be negative"],
    },

    // Variable utility line-items (electricity, water, etc.)
    utilityCharges: [
      {
        label: {
          type: String,
          required: true,
          trim: true,
        },
        amount: {
          type: Number,
          required: true,
          min: [0, "Utility charge amount cannot be negative"],
        },
      },
    ],

    // Appliance fees (e.g. electric fan, rice cooker)
    applianceFees: [
      {
        name: { type: String, required: true, trim: true },
        amount: {
          type: Number,
          required: true,
          min: [0, "Appliance fee cannot be negative"],
        },
        // One-time by default: a fee is only carried into the next month when
        // the landlady ticks "recurring" while reviewing the bill.
        recurring: { type: Boolean, default: false },
        // Set when the landlady approves/sends the bill that carries this fee.
        approvedAt: { type: Date, default: null },
      },
    ],

    // ── Deadline & penalty config ─────────────────────────────────────────────
    dueDate: {
      type: Date,
      required: [true, "Due date is required"],
    },

    // Number of days after dueDate before a penalty applies
    gracePeriodDays: {
      type: Number,
      default: 0,
      min: [0, "Grace period cannot be negative"],
    },

    // Daily penalty amount applied after (dueDate + gracePeriodDays)
    penaltyPerDay: {
      type: Number,
      default: 0,
      min: [0, "Penalty per day cannot be negative"],
    },

    // Hard cut-off date (e.g. eviction threshold) — informational
    cutOffDate: {
      type: Date,
      default: null,
    },

    // ── Payment status ────────────────────────────────────────────────────────
    status: {
      type: String,
      enum: {
        values: ["unpaid", "paid", "overdue"],
        message: "Status must be unpaid, paid, or overdue",
      },
      default: "unpaid",
    },

        // ── Bill review (L-014) ──────────────────────────────────────────────────
    // Separate from `status` above, which tracks PAYMENT (unpaid/paid/overdue).
    reviewStatus: {
      type: String,
      enum: {
        values: ["draft", "approved", "sent"],
        message: "Review status must be draft, approved, or sent",
      },
      default: "draft",
    },
    approvedAt: {
      type: Date,
      default: null,
    },

    // ── External API: Google Calendar Sync ───────────────────────────────────
    // Stores the unique Google Calendar event ID to update (patch) existing events
    // instead of creating duplicates on repeated syncs.
    googleCalendarEventId: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
  }
);

module.exports = mongoose.model("Billing", billingSchema);
