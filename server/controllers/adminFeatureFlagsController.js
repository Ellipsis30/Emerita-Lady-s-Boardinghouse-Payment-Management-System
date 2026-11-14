// ============================================================
// server/controllers/adminFeatureFlagsController.js
// ── ADMIN: Feature Flag Management API ───────────────────────
//
// GET  /api/admin/feature-flags
//   Returns all current flags + their labels.
//   Protected: requires a valid landlady JWT token.
//
// POST /api/admin/feature-flags
//   Body: { "flag": "qr_payment", "enabled": false }
//   Toggles one flag. Saves to disk immediately.
//   Protected: requires a valid landlady JWT token.
// ============================================================

const {
  readFlags,
  writeFlags,
  isExternalFlag,
  LABELS,
} = require("../config/featureFlags");
const developerApproval = require("../utils/developerApproval");
const logActivity = require("../utils/logActivity");

// ── GET /api/admin/feature-flags ─────────────────────────────
// Returns every flag with its current value + readable label.
// ─────────────────────────────────────────────────────────────
exports.getFlags = (req, res) => {
  const flags = readFlags();

  // Build a nice response array the UI can iterate over
  const result = Object.entries(flags).map(([key, value]) => ({
    key,
    label: LABELS[key] || key,
    enabled: value,
  }));

  return res.json({ flags: result });
};

// ── POST /api/admin/feature-flags ────────────────────────────
// Toggle a single flag on or off.
// Body: { flag: "qr_payment", enabled: true | false }
// ─────────────────────────────────────────────────────────────
exports.updateFlag = async (req, res) => {
  const { flag, enabled } = req.body;

  // Validate input
  if (!flag || typeof enabled !== "boolean") {
    return res.status(400).json({
      message: "Request body must include { flag: string, enabled: boolean }.",
    });
  }

  // Read current flags, update the one requested, save back to disk
  const flags = readFlags();

  if (!(flag in flags)) {
    return res.status(400).json({ message: `Unknown flag: "${flag}".` });
  }

  // Turning an external API ON is harmless; turning it OFF needs developer approval.
  if (!enabled && isExternalFlag(flag) && !developerApproval.isUnlocked()) {
    return res.status(409).json({
      code: "DEVELOPER_APPROVAL_REQUIRED",
      message:
        "External APIs are locked. Get developer approval in Technical Settings before turning one OFF.",
    });
  }

  flags[flag] = enabled;
  try {
    writeFlags(flags);
  } catch (err) {
    return res.status(500).json({
      message: "Could not save the feature setting. The existing setting remains in effect.",
    });
  }

  console.log(`[FEATURE FLAGS] Admin toggled "${flag}" → ${enabled ? "ON" : "OFF"}`);

  await logActivity(req, {
    actor: { type: "landlady", id: req.landlady.id },
    action: "settings.feature_flag.updated",
    description: `Turned ${LABELS[flag] || flag} ${enabled ? "ON" : "OFF"} via Technical Settings.`,
    target: `Feature flag ${flag}`,
  });

  return res.json({
    message: `Feature "${LABELS[flag] || flag}" has been turned ${enabled ? "ON" : "OFF"}.`,
    flag,
    enabled,
  });
};
