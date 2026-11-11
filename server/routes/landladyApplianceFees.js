const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Billing = require("../models/Billing");
const authLandlady = require("../middleware/authLandlady");

const STANDARD_APPLIANCE_FEE = 100;

// Totals are computed each time, never stored.
function buildTotals(billing) {
  const utilities = billing.utilityCharges.reduce((sum, u) => sum + u.amount, 0);
  const applianceFees = billing.applianceFees.reduce((sum, a) => sum + a.amount, 0);

  return {
    rent: billing.rentAmount,
    utilities,
    applianceFees,
    subtotal: billing.rentAmount + utilities + applianceFees,
  };
}

// PATCH /api/landlady/billing/:billingId/appliance-fees
// GET /api/landlady/billing
// Lists bills available for appliance-fee management.
router.get("/billing", authLandlady, async (req, res) => {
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
});


// Replaces the fee list, so one call covers add, edit, and remove.
router.patch(
  "/billing/:billingId/appliance-fees",
  authLandlady,
  async (req, res) => {
    try {
      if (!mongoose.isValidObjectId(req.params.billingId)) {
        return res.status(400).json({ message: "Invalid billing ID." });
      }

      const { applianceFees } = req.body;

      if (!Array.isArray(applianceFees)) {
        return res
          .status(400)
          .json({ message: "applianceFees must be an array." });
      }

      for (const fee of applianceFees) {
        const name =
          fee && typeof fee.name === "string" ? fee.name.trim() : "";

        const amountOk =
          fee &&
          typeof fee.amount === "number" &&
          fee.amount === STANDARD_APPLIANCE_FEE;

        if (!name || !amountOk) {
          return res.status(400).json({
            message:
              "Each appliance fee must have a name and an amount of exactly 100.",
          });
        }
      }

      const billing = await Billing.findById(req.params.billingId);

      if (!billing) {
        return res.status(404).json({ message: "Billing record not found." });
      }

      if (billing.reviewStatus === "sent") {
        return res.status(409).json({
          message: "This bill was already sent and can no longer be edited.",
        });
      }

      billing.applianceFees = applianceFees.map((fee) => ({
        name: fee.name.trim(),
        amount: fee.amount,
      }));

      await billing.save();

      return res.status(200).json({
        message: "Appliance fees updated.",
        applianceFees: billing.applianceFees,
        totals: buildTotals(billing),
      });
    } catch (err) {
      console.error("[APPLIANCE FEES ERROR]", err);
      return res
        .status(500)
        .json({ message: "Server error updating appliance fees." });
    }
  }
);

module.exports = router;