const express    = require("express");
const router     = express.Router();
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/adminFeatureFlagsController");

router.get("/", authLandlady, controller.getFlags);

router.post("/", authLandlady, controller.updateFlag);

module.exports = router;
