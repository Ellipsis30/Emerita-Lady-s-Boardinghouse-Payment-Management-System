const express = require("express");
const router = express.Router();
const verifyRecaptcha = require("../middleware/verifyRecaptcha");
const authLandlady = require("../middleware/authLandlady");
const landladyAuthController = require("../controllers/landladyAuthController");

router.post("/login", verifyRecaptcha, landladyAuthController.login);

// Current admin identity + permissions (used by the sidebar and User Management).
router.get("/me", authLandlady, (req, res) => res.json({ admin: req.landlady }));

router.post("/logout", landladyAuthController.logout);

module.exports = router;
