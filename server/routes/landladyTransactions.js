// server/routes/landladyTransactions.js
// L-010: Landlady overviews all verified transactions / receipts and deposit lock records
//
// Mounted at: /api/landlady/transactions
//
// GET /
// Query Params:
//   - tenantId: string (filter by tenant)
//   - month: number (1-12) or YYYY-MM
//   - type: "rent" | "reservation" | "other" | "all"
//   - method: "qr" | "cash" | "bank" | "all"
//   - page: number (default: 1)
//   - limit: number (default: 10)

const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const landladyTransactionsController = require("../controllers/landladyTransactionsController");

router.use(authLandlady);

// GET: List transactions with filters, pagination, total sum, and locked units overview
router.get("/", landladyTransactionsController.listTransactions);

module.exports = router;
