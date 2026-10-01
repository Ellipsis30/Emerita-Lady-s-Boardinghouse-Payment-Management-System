const express = require("express");
const Billing = require("../models/Billing");
const authTenant = require("../middleware/authTenant");

const router = express.Router();
const CUTOFF_WARNING_DAYS = 7;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

router.get("/", authTenant, async (req, res) => {
  try {
    const bill = await Billing.findOne({
      tenant: req.tenant.id,
      status: { $in: ["unpaid", "overdue"] },
      cutOffDate: { $ne: null },
    })
      .sort({ cutOffDate: 1 })
      .select("cutOffDate");

    if (!bill || !bill.cutOffDate) {
      return res.status(200).json({
        show: false,
        cutOffDate: bill?.cutOffDate || null,
        daysLeft: null,
        message: "No urgent cut-off notice.",
      });
    }

    const cutOffTime = new Date(bill.cutOffDate).getTime();
    const now = Date.now();
    const daysLeft = Math.ceil((cutOffTime - now) / MILLISECONDS_PER_DAY);
    const hasPassed = now >= cutOffTime;
    const show = hasPassed || daysLeft <= CUTOFF_WARNING_DAYS;

    let message = "No urgent cut-off notice.";
    if (show && hasPassed) {
      message = "Your bill is unpaid and its cut-off date has passed.";
    } else if (show && daysLeft === 0) {
      message = "Your bill is unpaid. The cut-off date is today.";
    } else if (show) {
      message = `Your bill is unpaid. Pay within ${daysLeft} day${daysLeft === 1 ? "" : "s"} to avoid cut-off.`;
    }

    return res.status(200).json({
      show,
      cutOffDate: bill.cutOffDate,
      daysLeft,
      message,
    });
  } catch (err) {
    console.error("[TENANT CUTOFF NOTICE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;