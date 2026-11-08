const express = require("express");
const router = express.Router();

const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/landladyReportsController");

// All endpoints require landlady authentication
router.use(authLandlady);

router.get("/", controller.getReport);

router.get("/financial", controller.getFinancial);

router.get("/operational", controller.getOperational);

router.get("/export/csv", controller.exportDetailedCsv);

router.get("/export.csv", controller.exportCsv);

module.exports = router;
