const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const controller = require("../controllers/adminUsersController");

// Owner-only: the "users" area is never tickable for other admins.
router.get("/", authLandlady, controller.listAdmins);

router.post("/", authLandlady, controller.createAccount);

router.patch("/:id", authLandlady, controller.updatePermissions);

module.exports = router;
