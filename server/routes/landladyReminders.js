const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/landladyRemindersController");

const router = express.Router();

router.get("/unpaid", authLandlady, controller.getUnpaid);

router.post("/send/:tenantId", authLandlady, controller.sendOne);

router.post("/send-all", authLandlady, controller.sendAll);

router.get("/history", authLandlady, controller.getHistory);

module.exports = router;
