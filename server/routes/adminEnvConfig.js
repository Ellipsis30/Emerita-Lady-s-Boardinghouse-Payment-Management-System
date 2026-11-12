const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/adminEnvConfigController");

router.get("/", authLandlady, controller.getConfig);
router.put("/", authLandlady, controller.updateConfig);

module.exports = router;
