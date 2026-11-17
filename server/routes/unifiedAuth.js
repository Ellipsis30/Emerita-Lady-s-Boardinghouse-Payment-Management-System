const express = require("express");
const router = express.Router();
const verifyRecaptcha = require("../middleware/verifyRecaptcha");
const unifiedAuthController = require("../controllers/unifiedAuthController");

// Single sign-in entry point: the response carries `portal: "admin" | "tenant"`.
router.post("/login", verifyRecaptcha, unifiedAuthController.login);

module.exports = router;
