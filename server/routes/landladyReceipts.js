// server/routes/landladyReceipts.js
// L-012: Landlady generates, views, and prints/downloads official receipts for logged transactions
//
// Mounted at: /api/landlady/receipts
//
// Endpoints:
//   GET /:paymentId         -> Structured receipt JSON data
//   GET /:paymentId/print   -> Standalone, print-ready, professional HTML receipt view
//   GET /:paymentId/download-> Downloadable HTML receipt view formatted for printing/PDF save

const express = require("express");
const router = express.Router();

const authLandlady = require("../middleware/authLandlady");
const {
  getReceipt,
  printReceipt,
  downloadReceipt,
} = require("../controllers/landladyReceiptsController");

router.use(authLandlady);

// ── GET /:paymentId (Structured JSON View) ──────────────────────────────────
router.get("/:paymentId", getReceipt);

// ── GET /:paymentId/print (Print-Friendly HTML View) ─────────────────────────
router.get("/:paymentId/print", printReceipt);

// ── GET /:paymentId/download (Direct HTML download for printing/offline saving) ─
router.get("/:paymentId/download", downloadReceipt);

module.exports = router;
