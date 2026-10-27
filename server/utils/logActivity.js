const AuditLog = require("../models/AuditLog");

async function logActivity(req, { actor, action, description, target = null }) {
  try {
    const ipAddress = req?.ip || req?.socket?.remoteAddress || null;
    return await AuditLog.create({ actor, action, description, target, ipAddress });
  } catch (err) {
    console.error("[AUDIT LOG WRITE ERROR]", err);
    return null;
  }
}

module.exports = logActivity;