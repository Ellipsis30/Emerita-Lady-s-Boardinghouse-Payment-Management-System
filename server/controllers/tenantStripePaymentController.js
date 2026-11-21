const crypto = require("crypto");
const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const Tenant = require("../models/Tenant");
const PAYMENT_TYPES = require("../config/paymentTypes");
const logActivity = require("../utils/logActivity");
const { notifyAdmin, tenantDisplayName } = require("../utils/notifyAdmin");
const stripeUtil = require("../utils/stripe");
const billingCycle = require("../utils/billingCycle");
const { isEnabled } = require("../config/featureFlags");

exports.getConfig = (req, res) => {
  const enabled = isEnabled("stripe");
  return res.json({
    enabled,
    configured: enabled && stripeUtil.isConfigured(),
    publishableKey: enabled ? (process.env.STRIPE_PUBLISHABLE_KEY || "") : "",
  });
};

exports.createCheckoutSession = async (req, res) => {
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

    const successUrl = `${baseUrl}/pay-now?stripe_status=success&ref=${encodeURIComponent(referenceNumber)}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseUrl}/pay-now?stripe_status=cancelled`;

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
    const stripeMsg = err.response?.data?.error?.message;
    console.error("[STRIPE CHECKOUT ERROR]", stripeMsg || err.message || err);
    return res.status(500).json({
      message: stripeMsg || "Could not start the card payment. Please try again.",
    });
  }
};

exports.confirmPayment = async (req, res) => {
  try {
    if (!isEnabled("stripe")) {
      return res.status(503).json({
        message: "Stripe payment verification is temporarily disabled by the administrator via technical settings.",
      });
    }

    const tenantId = req.tenant.id;
    const { referenceNumber, sessionId: requestedSessionId } = req.body;

    if (!referenceNumber && !requestedSessionId) {
      return res.status(400).json({ message: "referenceNumber or sessionId is required." });
    }

    const query = referenceNumber ? { referenceNumber } : { stripeSessionId: requestedSessionId };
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

    // Verify payment with Stripe. Prefer the session stored on our own record;
    // never let a client-supplied session ID approve a different payment.
    if (
      requestedSessionId &&
      payment.stripeSessionId &&
      requestedSessionId !== payment.stripeSessionId
    ) {
      return res.status(400).json({ message: "Payment session does not match this payment record." });
    }

    const sessionId = payment.stripeSessionId || requestedSessionId;
    if (!sessionId) {
      return res.status(400).json({ message: "No Stripe session is associated with this payment." });
    }

    const sessionData = await stripeUtil.retrieveSession(sessionId);

    if (!stripeUtil.sessionMatchesPayment(sessionData, payment)) {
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
        if (payment.type === "rent") {
          const confirmedAt = payment.reviewedAt || new Date();
          try {
            await billingCycle.advanceBillingCycle(bill, confirmedAt);
          } catch (cycleErr) {
            console.error("[BILLING CYCLE ERROR]", cycleErr.message);
          }
          try {
            await billingCycle.renewLeaseCycle(payment.tenant, bill._id, confirmedAt);
          } catch (leaseErr) {
            console.error("[LEASE CYCLE ERROR]", leaseErr.message);
          }
        }
      }
    }

    await logActivity(req, {
      actor: { type: "system", id: "stripe_gateway" },
      action: "payment.approved.stripe",
      description: `Payment ${payment.referenceNumber} for ₱${payment.amount} auto-approved via Stripe.`,
      target: `Payment ${payment.referenceNumber}`,
    });

    notifyAdmin({
      type: "payment",
      title: "Card payment received",
      message: `${await tenantDisplayName(payment.tenant)} paid ₱${Number(payment.amount).toFixed(2)} by card (${payment.referenceNumber}).`,
      link: "/admin/transactions",
      refId: payment.referenceNumber,
    });

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully! Your bill has been marked as PAID.",
      payment,
    });
  } catch (err) {
    console.error("[STRIPE CONFIRMATION ERROR]", err);
    return res.status(500).json({
      message: "Could not confirm the card payment. Please try again.",
    });
  }
};
