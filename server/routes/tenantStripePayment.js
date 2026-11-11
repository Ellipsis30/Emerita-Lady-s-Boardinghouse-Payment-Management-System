const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");
const router = express.Router();
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const Tenant = require("../models/Tenant");
const authTenant = require("../middleware/authTenant");
const PAYMENT_TYPES = require("../config/paymentTypes");
const logActivity = require("../utils/logActivity");
const stripeUtil = require("../utils/stripe");
const { isEnabled } = require("../config/featureFlags");

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/stripe/config
// Returns Stripe integration status to the frontend
// ─────────────────────────────────────────────────────────────────────────────
router.get("/config", authTenant, (req, res) => {
  const enabled = isEnabled("stripe");
  return res.json({
    enabled,
    configured: enabled && stripeUtil.isConfigured(),
    publishableKey: enabled ? (process.env.STRIPE_PUBLISHABLE_KEY || "") : "",
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tenant/stripe/create-checkout-session
// Generates a Stripe Checkout Session for card payments
// ─────────────────────────────────────────────────────────────────────────────
router.post("/create-checkout-session", authTenant, async (req, res) => {
  try {
    if (!isEnabled("stripe")) {
      return res.status(503).json({
        message: "Stripe card payment gateway is temporarily disabled by the administrator via technical settings.",
      });
    }

    const tenantId = req.tenant.id;
    const { billingId, type = "rent" } = req.body;

    // Validate payment type
    const typeConfig = PAYMENT_TYPES[type];
    if (!typeConfig) {
      return res.status(400).json({
        message: `Invalid payment type. Allowed: ${Object.keys(PAYMENT_TYPES).join(", ")}.`,
      });
    }

    const amount = typeConfig.amount;

    // Find tenant
    const tenant = await Tenant.findById(tenantId).select("firstName lastName email");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    const tenantName = `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim() || "Tenant";

    // Link billing record
    let bill = null;
    if (billingId && mongoose.isValidObjectId(billingId)) {
      bill = await Billing.findOne({ _id: billingId, tenant: tenantId });
    } else if (type === "rent") {
      bill = await Billing.findOne({
        tenant: tenantId,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: -1 });
    }

    // Generate unique reference number: PAY-STRIPE-YYYYMMDD-HEX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    const referenceNumber = `PAY-STRIPE-${dateStr}-${randomHex}`;

    // Determine host for redirect URLs
    const hostHeader = req.headers.host || "localhost:5000";
    const protocol = req.headers["x-forwarded-proto"] || (req.secure ? "https" : "http");
    const baseUrl = `${protocol}://${hostHeader}`;

    const successUrl = `${baseUrl}/tenant-dashboard.html?stripe_status=success&ref=${encodeURIComponent(referenceNumber)}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseUrl}/tenant-dashboard.html?stripe_status=cancelled`;

    // Create Checkout Session with Stripe
    const session = await stripeUtil.createCheckoutSession({
      amount,
      referenceNumber,
      tenantEmail: tenant.email,
      tenantName,
      billingId: bill ? bill._id : null,
      successUrl,
      cancelUrl,
      type,
    });

    // Record pending payment in MongoDB
    const payment = await Payment.create({
      tenant: tenantId,
      billing: bill ? bill._id : null,
      amount,
      type,
      method: "stripe",
      referenceNumber,
      stripeSessionId: session.sessionId,
      status: "pending",
    });

    await logActivity(req, {
      actor: { type: "tenant", id: tenantId },
      action: "payment.initiated.stripe",
      description: `Tenant initiated a Stripe card payment for ₱${amount}.`,
      target: `Payment ${payment.referenceNumber}`,
    });

    return res.status(200).json({
      success: true,
      url: session.url,
      sessionId: session.sessionId,
      referenceNumber,
      amount,
      mode: session.mode,
    });
  } catch (err) {
    console.error("[STRIPE CHECKOUT ERROR]", err);
    return res.status(500).json({
      message: err.message || "Failed to initiate Stripe card payment session.",
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tenant/stripe/confirm-payment
// Verifies Stripe Checkout completion and automatically marks the bill as PAID
// ─────────────────────────────────────────────────────────────────────────────
router.post("/confirm-payment", authTenant, async (req, res) => {
  try {
    if (!isEnabled("stripe")) {
      return res.status(503).json({
        message: "Stripe payment verification is temporarily disabled by the administrator via technical settings.",
      });
    }

    const tenantId = req.tenant.id;
    const { referenceNumber, sessionId } = req.body;

    if (!referenceNumber && !sessionId) {
      return res.status(400).json({ message: "referenceNumber or sessionId is required." });
    }

    const query = referenceNumber ? { referenceNumber } : { stripeSessionId: sessionId };
    const payment = await Payment.findOne(query);

    if (!payment) {
      return res.status(404).json({ message: "Payment record not found." });
    }

    if (payment.tenant.toString() !== tenantId) {
      return res.status(403).json({ message: "Unauthorized access to this payment record." });
    }

    // If already approved, return success idempotently
    if (payment.status === "approved") {
      return res.status(200).json({
        success: true,
        message: "Payment is already verified and approved.",
        payment,
      });
    }

    // Verify payment with Stripe
    const sessionData = await stripeUtil.retrieveSession(sessionId || payment.stripeSessionId);

    if (sessionData.payment_status !== "paid") {
      return res.status(400).json({
        message: "Stripe payment has not been completed yet.",
        status: sessionData.payment_status,
      });
    }

    // Auto-approve payment
    payment.status = "approved";
    payment.reviewedAt = new Date();
    payment.reviewNote = "Verified and paid automatically via Stripe Card Gateway.";
    await payment.save();

    // Auto-mark attached bill as PAID
    if (payment.billing) {
      const bill = await Billing.findById(payment.billing);
      if (bill) {
        bill.status = "paid";
        bill.approvedAt = new Date();
        await bill.save();
      }
    }

    await logActivity(req, {
      actor: { type: "system", id: "stripe_gateway" },
      action: "payment.approved.stripe",
      description: `Payment ${payment.referenceNumber} for ₱${payment.amount} auto-approved via Stripe.`,
      target: `Payment ${payment.referenceNumber}`,
    });

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully! Your bill has been marked as PAID.",
      payment,
    });
  } catch (err) {
    console.error("[STRIPE CONFIRMATION ERROR]", err);
    return res.status(500).json({
      message: err.message || "Failed to confirm Stripe payment.",
    });
  }
});

module.exports = router;

