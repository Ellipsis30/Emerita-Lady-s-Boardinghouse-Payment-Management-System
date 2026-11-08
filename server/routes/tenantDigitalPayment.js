const express = require("express");
const router = express.Router();
const authTenant = require("../middleware/authTenant");
const uploadReceipt = require("../middleware/upload");
const { uploadPreview } = require("../middleware/upload");
const tenantDigitalPaymentController = require("../controllers/tenantDigitalPaymentController");

// ── FEATURE FLAG: blocks receipt upload / proof submission when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");
router.use(featureFlag("digital_payment"));

// GET /api/tenant/digital-payment/types
// Exposes canonical payment types and integration status to authenticated tenants
router.get("/types", authTenant, tenantDigitalPaymentController.getTypes);

// POST /api/tenant/digital-payment/ocr-preview  (multipart/form-data, field: receipt)
// Quick OCR scan of an uploaded receipt for client-side auto-fill preview.
// Does NOT create any payment record — just returns extracted fields.
router.post("/ocr-preview", authTenant, uploadPreview, tenantDigitalPaymentController.ocrPreview);

// POST /api/tenant/digital-payment   (multipart/form-data)
// Fields: type ("rent" | "reservation"), referenceNumber, method ("qr" | "bank"), billingId?, receipt (file)
router.post("/", authTenant, uploadReceipt, tenantDigitalPaymentController.createPayment);

module.exports = router;
