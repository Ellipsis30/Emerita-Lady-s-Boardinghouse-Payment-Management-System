const express = require("express");
const router = express.Router();
const Notification = require("../models/Notification");
const authTenant = require("../middleware/authTenant");
const featureFlag = require("../middleware/featureFlag");

// Feature Flag Kill Switch (T-011)
router.use(featureFlag("tenant_notifications"));

// ─────────────────────────────────────────────────────────────────────────────
// T-011 | GET /api/tenant/notifications
// View notification log, newest first, optionally filtered by type
// e.g. GET /api/tenant/notifications?type=announcement
// ─────────────────────────────────────────────────────────────────────────────
router.get("/", authTenant, async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { type } = req.query;

    const filter = { tenant: tenantId };

    if (type) {
      const validTypes = ["reminder", "billing", "announcement"];
      if (!validTypes.includes(type)) {
        return res.status(400).json({
          message: `Invalid type filter. Must be one of: ${validTypes.join(", ")}.`,
        });
      }
      filter.type = type;
    }

    const notifications = await Notification.find(filter).sort({ createdAt: -1 });

    return res.status(200).json({ notifications });
  } catch (err) {
    console.error("[TENANT NOTIFICATIONS VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;