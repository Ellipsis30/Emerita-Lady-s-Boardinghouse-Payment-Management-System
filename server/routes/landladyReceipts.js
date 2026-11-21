// server/routes/landladyReceipts.js
// L-012: Landlady generates and downloads official PDF receipts for logged transactions
//
// Mounted at: /api/landlady/receipts
//
// Endpoints:
//   GET /:paymentId         -> Structured receipt JSON data
//   GET /:paymentId/pdf     -> PDF receipt download
//   GET /:paymentId/print   -> Legacy alias, now returns the PDF
//   GET /:paymentId/download-> Legacy alias, now returns the PDF

const express = require("express");
const router = express.Router();

const authLandlady = require("../middleware/authLandlady");
const exportRateLimit = require("../middleware/exportRateLimit");
const {
  getReceipt,
  pdfReceipt,
} = require("../controllers/landladyReceiptsController");

router.use(authLandlady);

router.get("/:paymentId", getReceipt);

const receiptLimit = exportRateLimit("receipt.pdf");
router.get("/:paymentId/pdf", receiptLimit, pdfReceipt);
router.get("/:paymentId/print", receiptLimit, pdfReceipt);
router.get("/:paymentId/download", receiptLimit, pdfReceipt);

module.exports = router;
