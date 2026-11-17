const mongoose = require("mongoose");
const AdminNotification = require("../models/AdminNotification");

// GET /api/landlady/notifications — newest 50 plus this admin's unread count.
exports.list = async (req, res) => {
  try {
    const adminId = req.landlady.id;
    const [rows, unreadCount] = await Promise.all([
      AdminNotification.find().sort({ createdAt: -1 }).limit(50).lean(),
      AdminNotification.countDocuments({ readBy: { $ne: adminId } }),
    ]);

    return res.status(200).json({
      unreadCount,
      notifications: rows.map((row) => ({
        id: String(row._id),
        type: row.type,
        title: row.title,
        message: row.message,
        link: row.link,
        refId: row.refId,
        read: (row.readBy || []).some((id) => String(id) === adminId),
        createdAt: row.createdAt,
      })),
    });
  } catch (err) {
    console.error("[ADMIN NOTIFICATIONS LIST ERROR]", err);
    return res.status(500).json({ message: "Server error loading notifications." });
  }
};

// PATCH /api/landlady/notifications/:id/read
exports.markRead = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification id." });
    }

    const updated = await AdminNotification.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { readBy: req.landlady.id } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: "Notification not found." });

    return res.status(200).json({ message: "Notification marked as read." });
  } catch (err) {
    console.error("[ADMIN NOTIFICATIONS READ ERROR]", err);
    return res.status(500).json({ message: "Server error updating notification." });
  }
};

// POST /api/landlady/notifications/read-all
exports.markAllRead = async (req, res) => {
  try {
    const result = await AdminNotification.updateMany(
      { readBy: { $ne: req.landlady.id } },
      { $addToSet: { readBy: req.landlady.id } }
    );
    return res.status(200).json({
      message: "All notifications marked as read.",
      updated: result.modifiedCount,
    });
  } catch (err) {
    console.error("[ADMIN NOTIFICATIONS READ-ALL ERROR]", err);
    return res.status(500).json({ message: "Server error updating notifications." });
  }
};
