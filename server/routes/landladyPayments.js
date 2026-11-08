const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const landladyPaymentsController = require("../controllers/landladyPaymentsController");

router.patch("/:paymentId/status", authLandlady, landladyPaymentsController.updatePaymentStatus);

module.exports = router;
