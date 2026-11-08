const express = require("express");
const router = express.Router();
const verifyRecaptcha = require("../middleware/verifyRecaptcha");
const landladyAuthController = require("../controllers/landladyAuthController");

router.post("/login", verifyRecaptcha, landladyAuthController.login);

router.post("/logout", landladyAuthController.logout);

module.exports = router;
