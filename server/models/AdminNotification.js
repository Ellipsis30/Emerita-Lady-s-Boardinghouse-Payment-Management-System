const mongoose = require("mongoose");

// Alerts for the admin portal, raised by tenant activity (reservation, payment,
// cash notice). readBy is per admin so one admin reading an alert does not hide
// it from the others.
const adminNotificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["reservation", "payment", "cash_notice", "bill_report", "reassign"],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    // SPA route opened when the admin clicks the notification.
    link: { type: String, required: true },
    refId: { type: String, default: null },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "Landlady" }],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

adminNotificationSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AdminNotification", adminNotificationSchema);
