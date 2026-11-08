const express    = require("express");
const router     = express.Router();

const authLandlady = require("../middleware/authLandlady");
const controller   = require("../controllers/landladyAuditLogController");

// All endpoints require landlady authentication
router.use(authLandlady);

router.get("/", controller.getLogs);

router.get("/actions", controller.getActions);

module.exports = router;
