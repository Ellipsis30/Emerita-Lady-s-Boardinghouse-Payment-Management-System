const axios = require("axios");
const { isEnabled } = require("../config/featureFlags");

// ─────────────────────────────────────────────────────────────────────────────
// Stripe Utility (External API: Card Payment Gateway)
// Uses Stripe REST API v1 directly via axios — no bulky SDK required.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true when STRIPE_SECRET_KEY is configured in .env.
 */
function isConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim() !== "");
}

/**
 * Creates a Stripe Checkout Session for card payments.
 *
 * @param {Object} params
 * @param {number} params.amount           - Payable amount in PHP
 * @param {string} params.referenceNumber  - Unique reference number (PAY-STRIPE-...)
 * @param {string} params.tenantEmail      - Tenant's email address
 * @param {string} params.tenantName       - Tenant's full name
 * @param {string} [params.billingId]      - Associated billing ID
 * @param {string} params.successUrl       - URL to redirect after successful card payment
 * @param {string} params.cancelUrl        - URL to redirect if payment is cancelled
 * @param {string} [params.type]           - Payment type ("rent" or "reservation")
 * @returns {Promise<{ sessionId: string, url: string, mode: "live"|"pending_keys" }>}
 */
async function createCheckoutSession({
  amount,
  referenceNumber,
  tenantEmail,
  tenantName,
  billingId,
  successUrl,
  cancelUrl,
  type = "rent",
}) {
  if (!isEnabled("stripe")) {
    throw new Error("Stripe is disabled by the administrator via technical settings.");
  }

  if (!isConfigured()) {
    return {
      sessionId: `demo_stripe_${Date.now()}`,
      url: null,
      mode: "pending_keys",
    };
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Invalid payment amount.");
  }

  const secretKey = process.env.STRIPE_SECRET_KEY.trim();
  const unitAmountInCentavos = Math.round(numericAmount * 100);

  const productLabel =
    type === "reservation"
      ? "Room Reservation Deposit"
      : "Monthly Room Rent";

  const formParams = new URLSearchParams();
  // Note: payment_method_types is deprecated by Stripe for Checkout Sessions (dynamic methods managed in Dashboard)
  formParams.append("mode", "payment");
  formParams.append("success_url", successUrl);
  formParams.append("cancel_url", cancelUrl);
  formParams.append("line_items[0][price_data][currency]", "php");
  formParams.append("line_items[0][price_data][unit_amount]", String(unitAmountInCentavos));
  formParams.append(
    "line_items[0][price_data][product_data][name]",
    `Emerita Boardinghouse - ${productLabel}`
  );
  formParams.append(
    "line_items[0][price_data][product_data][description]",
    `Reference: ${referenceNumber} · Tenant: ${tenantName || "Tenant"}`
  );
  formParams.append("line_items[0][quantity]", "1");
  formParams.append("client_reference_id", referenceNumber);
  formParams.append("metadata[referenceNumber]", referenceNumber);
  formParams.append("metadata[type]", type);
  if (billingId) {
    formParams.append("metadata[billingId]", String(billingId));
  }
  if (tenantEmail) {
    formParams.append("customer_email", tenantEmail);
  }

  const response = await axios.post(
    "https://api.stripe.com/v1/checkout/sessions",
    formParams.toString(),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Bearer ${secretKey}`,
      },
      timeout: 15000,
    }
  );

  return {
    sessionId: response.data.id,
    url: response.data.url,
    mode: "live",
  };
}

/**
 * Retrieves a checkout session from Stripe to verify payment status.
 */
async function retrieveSession(sessionId) {
  if (!isEnabled("stripe")) {
    throw new Error("Stripe is disabled by the administrator via technical settings.");
  }

  if (!isConfigured() || !sessionId || sessionId.startsWith("demo_")) {
    return {
      id: sessionId,
      payment_status: "paid", // simulate successful payment in demo mode
      mode: "demo",
    };
  }

  const secretKey = process.env.STRIPE_SECRET_KEY.trim();
  const response = await axios.get(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    {
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
      timeout: 10000,
    }
  );

  return response.data;
}

/**
 * Confirms a Checkout Session actually belongs to this payment before approving it.
 * Without this, a tenant could pass a different paid session ID and get their own
 * pending payment auto-approved.
 */
function sessionMatchesPayment(session, payment) {
  if (!session || !payment) return false;

  // Demo checkout (no Stripe keys configured) has no live metadata to compare.
  if (session.mode === "demo") return session.payment_status === "paid";

  if (session.payment_status !== "paid") return false;
  if ((session.currency || "").toLowerCase() !== "php") return false;

  const expectedCents = Math.round(Number(payment.amount) * 100);
  if (Number(session.amount_total) !== expectedCents) return false;
  if (!session.client_reference_id || session.client_reference_id !== payment.referenceNumber) return false;

  return true;
}

module.exports = {
  isConfigured,
  createCheckoutSession,
  retrieveSession,
  sessionMatchesPayment,
};

