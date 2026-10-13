const express = require("express");
const Billing = require("../models/Billing");
const authTenant = require("../middleware/authTenant");

const router = express.Router();
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

router.get("/", authTenant, async (req, res) => {
  try {
    const bill = await Billing.findOne({
      tenant: req.tenant.id,
      status: { $in: ["unpaid", "overdue"] },
    })
      .sort({ dueDate: 1 });

    if (!bill) {
      return res.status(200).json({
        show: false,
        cutOffDate: null,
        daysLeft: null,
        message: "No urgent cut-off notice.",
      });
    }

    const now = new Date();
    const daysLeft = bill.cutOffDate
      ? Math.ceil(
          (Date.UTC(
            bill.cutOffDate.getUTCFullYear(),
            bill.cutOffDate.getUTCMonth(),
            bill.cutOffDate.getUTCDate()
          ) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
            MILLISECONDS_PER_DAY
        )
      : null;
    const utilityTotal = (bill.utilityCharges || []).reduce(
      (sum, item) => sum + (item.amount || 0),
      0
    );

    return res.status(200).json({
      show: true,
      cutOffDate: bill.cutOffDate,
      daysLeft,
      dueDate: bill.dueDate,
      amountDue: bill.rentAmount + utilityTotal,
      message: bill.cutOffDate
        ? daysLeft < 0
          ? "Your bill is unpaid and its cut-off date has passed."
          : `Your bill is unpaid. ${daysLeft} day${daysLeft === 1 ? "" : "s"} remain until cut-off.`
        : "Your bill is unpaid. Please pay to avoid cut-off.",
    });
  } catch (err) {
    console.error("[TENANT CUTOFF NOTICE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;