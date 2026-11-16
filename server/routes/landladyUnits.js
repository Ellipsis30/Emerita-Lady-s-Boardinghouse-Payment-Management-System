const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/landladyUnitsController");

const router = express.Router();

router.get("/", authLandlady, controller.listUnits);

router.post("/", authLandlady, controller.createUnit);

router.patch("/:id", authLandlady, controller.updateUnit);

router.delete("/:id", authLandlady, controller.deleteUnit);

module.exports = router;
