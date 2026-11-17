const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/adminNotificationsController");

// Every signed-in admin sees the same feed; read state is tracked per admin.
router.get("/", authLandlady, controller.list);
router.post("/read-all", authLandlady, controller.markAllRead);
router.patch("/:id/read", authLandlady, controller.markRead);

module.exports = router;
