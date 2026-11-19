const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────────────────────
// Notification
// Log entries for reminders, billing dispatches, and landlady announcements.
// ─────────────────────────────────────────────────────────────────────────────
const notificationSchema = new mongoose.Schema(
  {
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: [true, "Tenant reference is required"],
    },
    type: {
      type: String,
      enum: {
        values: ["reminder", "billing", "announcement", "reservation"],
        message: "Type must be reminder, billing, announcement, or reservation",
      },
      required: [true, "Notification type is required"],
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
    },
    message: {
      type: String,
      required: [true, "Message is required"],
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    // L-016: set when the landlady manually sends a reminder (null = automatic/other)
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Landlady",
      default: null,
    },
    // L-016: the unpaid bills this reminder was about
    billings: [{ type: mongoose.Schema.Types.ObjectId, ref: "Billing" }],
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, // only createdAt, per spec
  }
);

module.exports = mongoose.model("Notification", notificationSchema);