const PaymentQrSettings = require("../models/PaymentQrSettings");

// GET /api/tenant/payment/qr/landlady-settings
// Returns the landlady's uploaded GCash & Maya QR codes and details.
exports.getLandladySettings = async (req, res) => {
  try {
    const settings = await PaymentQrSettings.findOne();
    return res.status(200).json({ settings: settings || null });
  } catch (err) {
    console.error("[LANDLADY SETTINGS ERROR]", err);
    return res.status(500).json({ message: "Failed to load landlady QR settings." });
  }
};
