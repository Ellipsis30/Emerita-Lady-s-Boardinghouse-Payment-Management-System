const express = require("express");
const authTenant = require("../middleware/authTenant");
const featureFlag = require("../middleware/featureFlag");
const tenantNotificationsController = require("../controllers/tenantNotificationsController");

const router = express.Router();

// Feature Flag Kill Switch (T-011)
router.use(featureFlag("tenant_notifications"));

router.get("/", authTenant, tenantNotificationsController.listNotifications);
router.post("/read-all", authTenant, tenantNotificationsController.markAllRead);

module.exports = router;
