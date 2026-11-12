// ============================================================
// server/controllers/adminEnvConfigController.js
// ── ADMIN: External API Environment Configuration ────────────
//
// GET  /api/admin/env-config
//   Returns external API fields with masked secrets and source.
//
// PUT  /api/admin/env-config
//   Body: { updates: { KEY: "value" }, clear: ["KEY"] }
//   Saves overrides to runtimeConfig.json and applies them now.
// ============================================================

const runtimeEnv = require("../config/runtimeEnv");
const logActivity = require("../utils/logActivity");

exports.getConfig = (req, res) => {
  return res.json(runtimeEnv.getStatus());
};

exports.updateConfig = async (req, res) => {
  const { updates, clear } = req.body || {};

  try {
    const result = runtimeEnv.save({ updates, clear });

    await logActivity(req, {
      actor: { type: "landlady", id: req.landlady.id },
      action: "settings.env_config.updated",
      description: `Updated external API configuration: ${result.changed.join(", ")}.`,
      target: "Environment configuration",
    });

    return res.json({
      message: "Configuration saved and applied.",
      changed: result.changed,
      ...result.status,
    });
  } catch (err) {
    return res.status(400).json({
      message: err.message || "Could not save the environment configuration.",
    });
  }
};
