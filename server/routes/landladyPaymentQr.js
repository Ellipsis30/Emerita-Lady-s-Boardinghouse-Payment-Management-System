const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const authTenant = require("../middleware/authTenant");
const {
  getLandladyQr,
  uploadQr,
  getTenantQr,
} = require("../controllers/landladyPaymentQrController");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/payment-qr
// Fetch current payment QR codes and e-wallet settings for admin
// ─────────────────────────────────────────────────────────────────────────────
router.get("/payment-qr", authLandlady, getLandladyQr);

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/landlady/payment-qr
// Upload or update GCash / Maya QR codes and account details
// ─────────────────────────────────────────────────────────────────────────────
router.post("/payment-qr", authLandlady, uploadQr);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/payment-qr
// Public/Tenant endpoint to fetch active QR codes for payments
// ─────────────────────────────────────────────────────────────────────────────
router.get("/payment-qr", authTenant, getTenantQr);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/payment-qr
// Public/Tenant endpoint to fetch active QR codes for payments
// ─────────────────────────────────────────────────────────────────────────────
router.get("/payment-qr", authTenant, getTenantQr);

module.exports = router;
