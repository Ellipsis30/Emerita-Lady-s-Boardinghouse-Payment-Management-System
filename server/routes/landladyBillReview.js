const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const {
  getBillList,
  getBillReview,
  updateBillReview,
  approveSendBill,
  resetBillDraft,
} = require("../controllers/landladyBillReviewController");

const router = express.Router();

// GET /api/landlady/billing
// Returns a summary list of all billing records for the dropdown in bill-review.
router.get("/billing", authLandlady, getBillList);

router.get(
  "/billing/:billingId/review",
  authLandlady,
  getBillReview
);

// PATCH /api/landlady/billing/:billingId/review
// Updates editable bill lines before the bill is sent.
router.patch(
  "/billing/:billingId/review",
  authLandlady,
  updateBillReview
);

// POST /api/landlady/billing/:billingId/approve-send
// Approves the final bill, marks it as sent, and emails the tenant.
router.post(
  "/billing/:billingId/approve-send",
  authLandlady,
  approveSendBill
);

// POST /api/landlady/billing/:billingId/reset-draft
// Resets a bill back to draft status so it can be re-tested from scratch.
router.post(
  "/billing/:billingId/reset-draft",
  authLandlady,
  resetBillDraft
);


module.exports = router;