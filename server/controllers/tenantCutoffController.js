const Billing = require("../models/Billing");

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

exports.getCutoff = async (req, res) => {
  try {
    const bill = await Billing.findOne({
      tenant: req.tenant.id,
      status: { $in: ["unpaid", "overdue"] },
    })
      .sort({ dueDate: 1 });

    if (!bill || !bill.cutOffDate) {
      return res.status(200).json({ show: false, message: "No cut-off scheduled." });
    }

    const now = new Date();
    const daysLeft = Math.ceil(
      (Date.UTC(
        bill.cutOffDate.getUTCFullYear(),
        bill.cutOffDate.getUTCMonth(),
        bill.cutOffDate.getUTCDate()
      ) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
        MILLISECONDS_PER_DAY
    );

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
      message: daysLeft < 0
        ? "Your bill is unpaid and its cut-off date has passed."
        : `Your bill is unpaid. ${daysLeft} day${daysLeft === 1 ? "" : "s"} remain until cut-off.`,
    });
  } catch (err) {
    console.error("[TENANT CUTOFF NOTICE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};
