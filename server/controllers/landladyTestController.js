// server/controllers/landladyTestController.js
// Development helper: seed a dummy approved payment for quick UI testing.

const Payment = require("../models/Payment");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");

exports.seedPayment = async (req, res) => {
  try {
    // Grab any existing tenant and unit for linking (fallback to null if none).
    const tenant = await Tenant.findOne();
    const unit = await Unit.findOne();
    const referenceNumber = `TEST-${Date.now()}`;
    const payment = await Payment.create({
      referenceNumber,
      amount: 1800,
      type: "rent",
      method: "cash",
      status: "approved",
      tenant: tenant ? tenant._id : null,
      unit: unit ? unit._id : null,
    });
    return res.status(201).json({ message: "Test payment created", payment });
  } catch (err) {
    console.error("[TEST SEED PAYMENT ERROR]", err);
    return res.status(500).json({ message: "Failed to seed test payment", error: err.message });
  }
};
