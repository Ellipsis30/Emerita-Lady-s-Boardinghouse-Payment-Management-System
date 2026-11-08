const express = require("express");
const verifyRecaptcha = require("../middleware/verifyRecaptcha");
const authTenant = require("../middleware/authTenant");
const tenantAuthController = require("../controllers/tenantAuthController");

const router = express.Router();

router.post("/register", tenantAuthController.register);
router.post("/login", verifyRecaptcha, tenantAuthController.login);
router.post("/resend-otp", tenantAuthController.resendOtp);
router.post("/verify-otp", tenantAuthController.verifyOtp);
router.post("/logout", authTenant, tenantAuthController.logout);
router.get("/google-config", tenantAuthController.googleConfig);
router.post("/google", tenantAuthController.google);

module.exports = router;
