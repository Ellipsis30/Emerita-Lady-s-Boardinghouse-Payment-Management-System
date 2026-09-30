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
        values: ["reminder", "billing", "announcement"],
        message: "Type must be reminder, billing, or announcement",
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
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, // only createdAt, per spec
  }
);

module.exports = mongoose.model("Notification", notificationSchema);