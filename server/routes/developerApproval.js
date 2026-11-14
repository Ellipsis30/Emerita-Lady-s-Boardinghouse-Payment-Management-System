const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/developerApprovalController");

// Admin: check unlock state, request approval, lock again.
router.get("/status", authLandlady, controller.getStatus);
router.post("/request", authLandlady, controller.requestApproval);
router.post("/lock", authLandlady, controller.lock);

// Developer: the emailed link. Public by design — the token is the credential.
// shortcut: state-changing GET so the link works straight from email; single-use + 10-min expiry keeps it bounded.
router.get("/approve/:token", controller.approvePage);

module.exports = router;
