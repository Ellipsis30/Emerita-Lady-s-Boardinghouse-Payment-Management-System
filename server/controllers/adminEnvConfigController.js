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
const { isEnabled } = require("../config/featureFlags");
const developerApproval = require("../utils/developerApproval");
const logActivity = require("../utils/logActivity");

const FLAG_BY_GROUP = Object.fromEntries(
  runtimeEnv.GROUPS.map((group) => [group.key, group.flag])
);

// Credentials may only be changed while the matching external API switch is OFF.
function lockedKeys(keys) {
  return keys.filter((key) => {
    const field = runtimeEnv.FIELDS[key];
    const flag = field && FLAG_BY_GROUP[field.group];
    return flag && isEnabled(flag);
  });
}

exports.getConfig = (req, res) => {
  return res.json(runtimeEnv.getStatus());
};

exports.updateConfig = async (req, res) => {
  const { updates, clear } = req.body || {};

  const touched = [
    ...Object.keys(updates && typeof updates === "object" ? updates : {}),
    ...(Array.isArray(clear) ? clear : []),
  ];
  // Every editable group is an external API, so any credential change needs the unlock.
  if (touched.length && !developerApproval.isUnlocked()) {
    return res.status(409).json({
      code: "DEVELOPER_APPROVAL_REQUIRED",
      message:
        "External APIs are locked. Get developer approval in Technical Settings before changing credentials.",
    });
  }

  const locked = lockedKeys(touched);

  if (locked.length) {
    const flag = FLAG_BY_GROUP[runtimeEnv.FIELDS[locked[0]].group];
    return res.status(409).json({
      message: `Turn OFF the ${flag} switch in Feature Flags before editing its credentials.`,
    });
  }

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
