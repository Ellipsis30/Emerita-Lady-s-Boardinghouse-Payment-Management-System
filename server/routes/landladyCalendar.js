const express = require("express");
const Billing = require("../models/Billing");
const authLandlady = require("../middleware/authLandlady");

const router = express.Router();

router.get("/", authLandlady, async (req, res) => {
  try {
    const now = new Date();
    const year = req.query.year === undefined ? now.getUTCFullYear() : Number(req.query.year);
    const month = req.query.month === undefined ? now.getUTCMonth() + 1 : Number(req.query.month);
    if (!Number.isInteger(year) || year < 1900 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
      return res.status(400).json({ message: "Provide a valid year and month (1-12)." });
    }

    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const bills = await Billing.find({ dueDate: { $gte: start, $lt: end } })
      .populate("tenant", "firstName lastName email")
      .sort({ dueDate: 1, _id: 1 })
      .lean();

    const dueDates = bills.map((bill) => {
      const dueDay = Date.UTC(
        bill.dueDate.getUTCFullYear(),
        bill.dueDate.getUTCMonth(),
        bill.dueDate.getUTCDate()
      );
      const status = bill.status === "paid"
        ? "paid"
        : dueDay < today || bill.status === "overdue"
          ? "overdue"
          : "unpaid";

      return {
        billingId: bill._id,
        tenant: bill.tenant,
        dueDate: bill.dueDate,
        billingMonth: bill.billingMonth,
        amountDue: bill.rentAmount + (bill.utilityCharges || []).reduce(
          (sum, charge) => sum + (charge.amount || 0),
          0
        ),
        status,
      };
    });

    return res.status(200).json({ year, month, dueDates });
  } catch (err) {
    console.error("[LANDLADY CALENDAR ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;