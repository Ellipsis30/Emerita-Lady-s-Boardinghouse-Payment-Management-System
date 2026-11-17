const AdminNotification = require("../models/AdminNotification");
const Tenant = require("../models/Tenant");

// Fire-and-forget: a notification write must never break the tenant request
// that caused it.
function notifyAdmin(notification) {
  return AdminNotification.create(notification).catch((err) =>
    console.error("[ADMIN NOTIFY ERROR]", err)
  );
}

// The tenant token only carries an id, so fetch a name for the message.
async function tenantDisplayName(tenantId) {
  try {
    const tenant = await Tenant.findById(tenantId).select("firstName lastName").lean();
    const name = tenant ? `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim() : "";
    return name || "A tenant";
  } catch {
    return "A tenant";
  }
}

module.exports = { notifyAdmin, tenantDisplayName };
