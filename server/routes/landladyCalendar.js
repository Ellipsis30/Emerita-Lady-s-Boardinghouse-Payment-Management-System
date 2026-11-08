const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/landladyCalendarController");

const router = express.Router();

router.get("/", authLandlady, controller.getCalendar);

router.get("/google-sync-url", authLandlady, controller.getGoogleSyncUrl);

router.post("/sync-all", authLandlady, controller.syncAll);

module.exports = router;
