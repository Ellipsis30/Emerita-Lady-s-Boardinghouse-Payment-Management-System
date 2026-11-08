const express = require("express");
const router = express.Router();
const authTenant = require("../middleware/authTenant");
const tenantStripePaymentController = require("../controllers/tenantStripePaymentController");

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/stripe/config
// Returns Stripe integration status to the frontend
// ─────────────────────────────────────────────────────────────────────────────
router.get("/config", authTenant, tenantStripePaymentController.getConfig);

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tenant/stripe/create-checkout-session
// Generates a Stripe Checkout Session for card payments
// ─────────────────────────────────────────────────────────────────────────────
router.post("/create-checkout-session", authTenant, tenantStripePaymentController.createCheckoutSession);

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tenant/stripe/confirm-payment
// Verifies Stripe Checkout completion and automatically marks the bill as PAID
// ─────────────────────────────────────────────────────────────────────────────
router.post("/confirm-payment", authTenant, tenantStripePaymentController.confirmPayment);

module.exports = router;
