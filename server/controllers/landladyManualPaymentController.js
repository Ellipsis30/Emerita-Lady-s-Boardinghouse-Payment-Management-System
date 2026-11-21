// server/controllers/landladyManualPaymentController.js
// L-011 ★: Landlady manually records cash or direct bank transfer payments received from tenants.
//
// Mounted at: /api/landlady/manual-payments
//
// POST /
// Body:
//   - tenantId: ObjectId of the tenant
//   - billingId: ObjectId of the billing document
//   - amount: number > 0
//   - method: "cash" | "bank"
//   - referenceNumber: string (required for bank, optional/auto-generated for cash)
//   - dateReceived: ISO date or string (defaults to now)

const mongoose = require("mongoose");

const Payment = require("../models/Payment");
const Billing = require("../models/Billing");
const Tenant = require("../models/Tenant");
const Lease = require("../models/Lease");
const logActivity = require("../utils/logActivity");
const googleCalendar = require("../utils/googleCalendar");
const billingCycle = require("../utils/billingCycle");

// GET /unpaid-bills/:tenantId (Helper endpoint for UI dropdowns)
exports.getUnpaidBills = async (req, res) => {
  try {
    const { tenantId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ message: "Invalid tenant ID." });
    }

    const bills = await Billing.find({
      tenant: tenantId,
      status: { $in: ["unpaid", "overdue"] },
    })
      .sort({ dueDate: 1 })
      .lean();

    // For each bill, calculate existing approved payments to know remaining balance
    const enrichedBills = await Promise.all(
      bills.map(async (bill) => {
        const totalDue =
          bill.rentAmount +
          (bill.utilityCharges || []).reduce((sum, u) => sum + (u.amount || 0), 0) +
          (bill.applianceFees || []).reduce((sum, a) => sum + (a.amount || 0), 0);

        const existingPayments = await Payment.find({
          billing: bill._id,
          status: "approved",
        }).lean();

        const paidSoFar = existingPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
        const remaining = Math.max(0, totalDue - paidSoFar);

        return {
          ...bill,
          totalDue,
          paidSoFar,
          remainingBalance: remaining,
        };
      })
    );

    return res.json({ bills: enrichedBills });
  } catch (err) {
    console.error("[LANDLADY MANUAL PAYMENT GET BILLS ERROR]", err);
    return res.status(500).json({ message: "Unable to retrieve tenant bills." });
  }
};

// POST: Record a payment received by the landlady
exports.recordPayment = async (req, res) => {
  try {
    const {
      tenantId,
      billingId,
      amount,
      method,
      referenceNumber,
      dateReceived,
    } = req.body;

    // ── 1. Validation ──────────────────────────────────────────────────────────
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ message: "A valid tenantId is required." });
    }

    if (!billingId || !mongoose.Types.ObjectId.isValid(billingId)) {
      return res.status(400).json({ message: "A valid billingId is required." });
    }

    const numAmount = Number(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ message: "Payment amount must be a positive number greater than 0." });
    }

    const normMethod = (method || "").toLowerCase().trim();
    if (!["cash", "bank"].includes(normMethod)) {
      return res.status(400).json({ message: "Payment method must be 'cash' or 'bank'." });
    }

    let finalRef = (referenceNumber || "").trim();
    if (normMethod === "bank") {
      if (!finalRef) {
        return res.status(400).json({ message: "A bank reference number is required for bank transfers." });
      }
      // Check for duplicate reference number
      const existingRef = await Payment.findOne({ referenceNumber: finalRef }).lean();
      if (existingRef) {
        return res.status(409).json({ message: `Duplicate reference number: "${finalRef}" is already recorded.` });
      }
    } else {
      // For cash, auto-generate unique reference if not manually provided
      if (!finalRef) {
        finalRef = `CASH-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      } else {
        const existingRef = await Payment.findOne({ referenceNumber: finalRef }).lean();
        if (existingRef) {
          return res.status(409).json({ message: `Duplicate reference number: "${finalRef}" is already recorded.` });
        }
      }
    }

    const paymentDate = dateReceived ? new Date(dateReceived) : new Date();
    if (isNaN(paymentDate.getTime())) {
      return res.status(400).json({ message: "Invalid dateReceived provided." });
    }

    // ── 2. Confirm Tenant & Bill ──────────────────────────────────────────────
    const tenant = await Tenant.findById(tenantId).lean();
    if (!tenant) {
      return res.status(404).json({ message: "Tenant record not found." });
    }

    const bill = await Billing.findById(billingId);
    if (!bill) {
      return res.status(404).json({ message: "Billing record not found." });
    }

    if (bill.tenant.toString() !== tenantId.toString()) {
      return res.status(400).json({ message: "The selected bill does not belong to this tenant." });
    }

    // Find tenant's active unit from Lease (for linking payment to unit)
    const activeLease = await Lease.findOne({ tenant: tenantId, status: "active" }).lean();
    const unitId = activeLease ? activeLease.unit : null;

    // ── 3. Calculate Bill Total and Remaining Balance ─────────────────────────
    const totalDue =
      bill.rentAmount +
      (bill.utilityCharges || []).reduce((sum, u) => sum + (u.amount || 0), 0) +
      (bill.applianceFees || []).reduce((sum, a) => sum + (a.amount || 0), 0);

    const existingPayments = await Payment.find({
      billing: bill._id,
      status: "approved",
    }).lean();

    const paidSoFar = existingPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const remainingBalance = Math.max(0, totalDue - paidSoFar);

    if (remainingBalance <= 0) {
      return res.status(400).json({
        message: "This bill has already been fully paid.",
        totalDue,
        paidSoFar,
        remainingBalance: 0,
      });
    }

    // ── 4. Block Overpayment ──────────────────────────────────────────────────
    if (numAmount > remainingBalance) {
      return res.status(400).json({
        message: `Payment amount (₱${numAmount.toFixed(2)}) exceeds remaining balance (₱${remainingBalance.toFixed(2)}).`,
        totalDue,
        paidSoFar,
        remainingBalance,
      });
    }

    // ── 5. Create Approved Payment (Recorded by Landlady) ──────────────────────
    const payment = new Payment({
      tenant: tenantId,
      billing: bill._id,
      amount: numAmount,
      type: "rent",
      method: normMethod,
      referenceNumber: finalRef,
      status: "approved", // Approved right away per spec L-011
      unit: unitId,
      reviewedBy: req.landlady.id,
      reviewedAt: new Date(),
      reviewNote: `Manual payment recorded by landlady via ${normMethod.toUpperCase()}`,
      createdAt: paymentDate,
    });

    await payment.save();

    // ── 6. Update Billing Status ──────────────────────────────────────────────
    const newTotalPaid = paidSoFar + numAmount;
    const isFullyPaid = newTotalPaid >= totalDue;

    if (isFullyPaid) {
      bill.status = "paid";
    }
    await bill.save();
    googleCalendar.syncBillQuietly(bill._id);
    if (isFullyPaid) {
      const confirmedAt = payment.reviewedAt || new Date();
      try {
        await billingCycle.advanceBillingCycle(bill, confirmedAt);
      } catch (cycleErr) {
        console.error("[BILLING CYCLE ERROR]", cycleErr.message);
      }
      try {
        await billingCycle.renewLeaseCycle(tenantId, bill._id, confirmedAt);
      } catch (leaseErr) {
        console.error("[LEASE CYCLE ERROR]", leaseErr.message);
      }
    }

    logActivity(req, {
      actor:       { type: "landlady", id: req.landlady.id },
      action:      "payment_approved",
      description: `Landlady manually recorded and approved a ${normMethod.toUpperCase()} payment of PHP ${numAmount.toFixed(2)}.`,
      target:      finalRef,
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: `Manual payment of ₱${numAmount.toFixed(2)} successfully recorded and approved.`,
      payment: {
        id: payment._id,
        referenceNumber: payment.referenceNumber,
        amount: payment.amount,
        method: payment.method,
        status: payment.status,
        dateReceived: payment.createdAt,
      },
      bill: {
        id: bill._id,
        billingMonth: bill.billingMonth,
        status: bill.status,
        totalDue,
        newTotalPaid,
        remainingBalance: Math.max(0, totalDue - newTotalPaid),
        isFullyPaid,
      },
    });
  } catch (error) {
    console.error("[LANDLADY MANUAL PAYMENT ERROR]", error);
    return res.status(500).json({
      message: error.message || "Unable to record the payment. Please try again.",
    });
  }
};
