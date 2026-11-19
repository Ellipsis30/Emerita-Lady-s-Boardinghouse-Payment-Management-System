const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");
const logActivity = require("../utils/logActivity");

exports.updatePaymentStatus = async (req, res) => {
  try {
    const { paymentId } = req.params;
    const { status } = req.body;
    if (!mongoose.isValidObjectId(paymentId)) {
      return res.status(400).json({ message: "Provide a valid payment ID." });
    }
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ message: "Status must be approved or rejected." });
    }
    const penaltyAmount = req.body.penaltyAmount === undefined ? 0 : Number(req.body.penaltyAmount);
    if (!Number.isFinite(penaltyAmount) || penaltyAmount < 0) {
      return res.status(400).json({ message: "Penalty amount must be a non-negative number." });
    }
    const pendingPayment = await Payment.findOne({ _id: paymentId, status: "pending" }).select("amount").lean();
    if (!pendingPayment) {
      const exists = await Payment.exists({ _id: paymentId });
      return res.status(exists ? 409 : 404).json({
        message: exists ? "Only pending payments can be reviewed." : "Payment not found.",
      });
    }
    if (penaltyAmount > pendingPayment.amount) {
      return res.status(400).json({ message: "Penalty amount cannot exceed the payment amount." });
    }

    const payment = await Payment.findOneAndUpdate(
      { _id: paymentId, status: "pending" },
      { $set: { status, penaltyAmount: status === "approved" ? penaltyAmount : 0 } },
      { new: true, runValidators: true }
    );
    if (!payment) {
      return res.status(409).json({ message: "This payment has already been reviewed." });
    }

    await logActivity(req, {
      actor: { type: "landlady", id: req.landlady.id },
      action: `payment.${status}`,
      description: `Landlady ${status} ${payment.method} ${payment.type} payment for ${payment.amount}.`,
      target: `Payment ${payment.referenceNumber}`,
    });

    if (status === "approved" && payment.billing) {
      const bill = await Billing.findById(payment.billing);
      if (bill) {
        const approvedPayments = await Payment.find({ billing: bill._id, status: "approved" })
          .select("amount")
          .lean();
        const totalCollected = approvedPayments.reduce((total, item) => total + (Number(item.amount) || 0), 0);
        const totalCharges = (Number(bill.rentAmount) || 0)
          + (bill.utilityCharges || []).reduce((total, item) => total + (Number(item.amount) || 0), 0)
          + (bill.applianceFees || []).reduce((total, item) => total + (Number(item.amount) || 0), 0);
        bill.status = totalCollected >= totalCharges
          ? "paid"
          : new Date(bill.dueDate) < new Date()
            ? "overdue"
            : "unpaid";
        await bill.save();
      }
    }

    if (payment.tenant) {
      const amount = Number(payment.amount).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      Notification.create({
        tenant: payment.tenant,
        type: "billing",
        title: status === "approved" ? "Payment approved" : "Payment rejected",
        message: status === "approved"
          ? `Your payment of ₱${amount} (${payment.referenceNumber}) was approved.`
          : `Your payment of ₱${amount} (${payment.referenceNumber}) was rejected. Please check your receipt and try again.`,
        sentBy: req.landlady.id,
      }).catch((err) => console.error("[TENANT PAYMENT NOTICE ERROR]", err.message));
    }

    return res.status(200).json({
      message: `Payment ${status}.`,
      payment: {
        id: payment._id,
        referenceNumber: payment.referenceNumber,
        status: payment.status,
        penaltyAmount: payment.penaltyAmount || 0,
      },
    });
  } catch (err) {
    console.error("[LANDLADY PAYMENT REVIEW ERROR]", err);
    return res.status(500).json({ message: "Could not update the payment status. Please try again." });
  }
};
