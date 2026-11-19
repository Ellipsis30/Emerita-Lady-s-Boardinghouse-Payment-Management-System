const express = require("express");
const authTenant = require("../middleware/authTenant");
const tenantProfileController = require("../controllers/tenantProfileController");

const router = express.Router();

router.get("/", authTenant, tenantProfileController.getProfile);
router.patch("/", authTenant, tenantProfileController.updateProfile);
router.patch(
  "/avatar",
  authTenant,
  tenantProfileController.uploadAvatar,
  tenantProfileController.updateAvatar
);

module.exports = router;
