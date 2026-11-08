const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const {
  getBillReview,
  updateBillReview,
  approveSendBill,
} = require("../controllers/landladyBillReviewController");

const router = express.Router();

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


module.exports = router;
