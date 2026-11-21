const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/landladyTestController");

const router = express.Router();
router.use(authLandlady);

router.post("/seed-payment", controller.seedPayment);
router.post("/migrate-rent-amounts", controller.migrateRentAmounts);

module.exports = router;
