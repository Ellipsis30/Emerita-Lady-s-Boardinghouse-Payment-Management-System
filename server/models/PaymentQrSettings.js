const mongoose = require("mongoose");

const paymentQrSettingsSchema = new mongoose.Schema(
  {
    gcashQrUrl: {
      type: String,
      default: "",
      trim: true,
    },
    gcashAccountName: {
      type: String,
      default: "",
      trim: true,
    },
    gcashAccountNumber: {
      type: String,
      default: "",
      trim: true,
    },
    mayaQrUrl: {
      type: String,
      default: "",
      trim: true,
    },
    mayaAccountName: {
      type: String,
      default: "",
      trim: true,
    },
    mayaAccountNumber: {
      type: String,
      default: "",
      trim: true,
    },
    instructions: {
      type: String,
      default: "Scan the QR code using your GCash or Maya app, or send directly to the mobile number. Make sure to save a screenshot of the confirmed payment receipt to upload in Step 2.",
      trim: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Landlady",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("PaymentQrSettings", paymentQrSettingsSchema, "payment_qr_settings");

