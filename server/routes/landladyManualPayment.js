// server/routes/landladyManualPayment.js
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

const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const landladyManualPaymentController = require("../controllers/landladyManualPaymentController");

// Protect every endpoint in this router
router.use(authLandlady);

// GET /unpaid-bills/:tenantId (Helper endpoint for UI dropdowns)
router.get("/unpaid-bills/:tenantId", landladyManualPaymentController.getUnpaidBills);

// POST: Record a payment received by the landlady
router.post("/", landladyManualPaymentController.recordPayment);

module.exports = router;
