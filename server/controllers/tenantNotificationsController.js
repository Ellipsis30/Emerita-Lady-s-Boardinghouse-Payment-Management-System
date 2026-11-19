const Notification = require("../models/Notification");

// ─────────────────────────────────────────────────────────────────────────────
// T-011 | GET /api/tenant/notifications
// View notification log, newest first, optionally filtered by type
// e.g. GET /api/tenant/notifications?type=announcement
// ─────────────────────────────────────────────────────────────────────────────
exports.listNotifications = async (req, res) => {
  try {
    const tenantId = req.tenant.id;
    const { type } = req.query;

    const filter = { tenant: tenantId };

    if (type) {
      const validTypes = ["reminder", "billing", "announcement", "reservation"];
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
};

// POST /api/tenant/notifications/read-all
exports.markAllRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { tenant: req.tenant.id, isRead: false },
      { $set: { isRead: true } }
    );
    return res.status(200).json({
      message: "All notifications marked as read.",
      updated: result.modifiedCount,
    });
  } catch (err) {
    console.error("[TENANT NOTIFICATIONS READ ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};
