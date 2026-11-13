const Billing = require("../models/Billing");

// GET /api/landlady/billing
// Lists bills available for appliance-fee management.
async function listApplianceBills(req, res) {
  try {
    const billings = await Billing.find({})
      .populate("tenant", "firstName lastName email")
      .sort({ billingMonth: -1, dueDate: -1 })
      .lean();

    const bills = billings.map((billing) => ({
      id: billing._id,
      tenant: billing.tenant,
      billingMonth: billing.billingMonth,
      dueDate: billing.dueDate,
      rentAmount: billing.rentAmount,
      utilityCharges: billing.utilityCharges,
      applianceFees: billing.applianceFees,
      reviewStatus: billing.reviewStatus,
      totals: {
        rent: billing.rentAmount,
        utilities: billing.utilityCharges.reduce(
          (sum, charge) => sum + charge.amount,
          0
        ),
        applianceFees: billing.applianceFees.reduce(
          (sum, fee) => sum + fee.amount,
          0
        ),
        subtotal:
          billing.rentAmount +
          billing.utilityCharges.reduce(
            (sum, charge) => sum + charge.amount,
            0
          ) +
          billing.applianceFees.reduce((sum, fee) => sum + fee.amount, 0),
      },
    }));

    return res.status(200).json({ bills });
  } catch (err) {
    console.error("[APPLIANCE BILLING LIST ERROR]", err);
    return res.status(500).json({
      message: "Server error loading billing records.",
    });
  }
}


module.exports = {
  listApplianceBills,
};
