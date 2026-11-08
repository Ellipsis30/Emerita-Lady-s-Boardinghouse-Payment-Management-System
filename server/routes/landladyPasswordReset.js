// server/routes/landladyPasswordReset.js

const express = require("express");
const router = express.Router();
const landladyPasswordResetController = require("../controllers/landladyPasswordResetController");

router.post("/forgot-password", landladyPasswordResetController.forgotPassword);

router.post("/verify-reset-code", landladyPasswordResetController.verifyResetCode);

router.post("/reset-password", landladyPasswordResetController.resetPassword);

module.exports = router;
