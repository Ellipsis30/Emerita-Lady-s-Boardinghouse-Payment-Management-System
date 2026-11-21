const express = require("express");
const router = express.Router();

const authLandlady = require("../middleware/authLandlady");
const exportRateLimit = require("../middleware/exportRateLimit");
const controller = require("../controllers/landladyReportsController");

// All endpoints require landlady authentication
router.use(authLandlady);

router.get("/", controller.getReport);

router.get("/financial", controller.getFinancial);

router.get("/operational", controller.getOperational);

router.get("/export/csv", exportRateLimit("reports.csv"), controller.exportDetailedCsv);

router.get("/export.csv", exportRateLimit("reports.csv"), controller.exportCsv);

router.get("/export/pdf", exportRateLimit("reports.pdf"), controller.exportPdf);
router.get("/export.pdf", exportRateLimit("reports.pdf"), controller.exportPdf);

module.exports = router;
