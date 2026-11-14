// ============================================================
// server/controllers/developerApprovalController.js
// ── Developer approval for external API changes ─────────────
//
// GET  /api/developer-approval/status        (admin)
// POST /api/developer-approval/request       (admin)
// POST /api/developer-approval/lock          (admin)
// GET  /api/developer-approval/approve/:token (developer, emailed link)
// ============================================================

const mongoose = require("mongoose");
const developerApproval = require("../utils/developerApproval");
const sendEmail = require("../utils/sendEmail");
const logActivity = require("../utils/logActivity");

const UNLOCK_MINUTES = Math.round(developerApproval.UNLOCK_MS / 60000);

function baseUrl(req) {
  const configured = (process.env.PUBLIC_BASE_URL || "").trim();
  return (configured || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
}

exports.getStatus = (req, res) => {
  return res.json(developerApproval.getStatus());
};

exports.requestApproval = async (req, res) => {
  const developerEmail = (process.env.DEVELOPER_EMAIL || "").trim();

  if (!developerEmail) {
    return res.status(503).json({
      message:
        "DEVELOPER_EMAIL is not set in server/.env. Add the developer's address and restart the server.",
    });
  }

  let request;
  try {
    request = developerApproval.requestApproval({ requestedBy: req.landlady.id });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }

  const link = `${baseUrl(req)}/api/developer-approval/approve/${request.token}`;
  let emailSimulated = false;

  try {
    const sent = await sendEmail({
      to: developerEmail,
      subject: "Emerita: approve external API changes",
      // Bypasses the email_service kill switch: approval must work even when email is OFF.
      bypassKillSwitch: true,
      html: `
        <p>An admin requested permission to change Emerita's external API settings.</p>
        <p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#087e75;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Approve external API changes</a></p>
        <p>The link expires in 10 minutes and works once. Approval unlocks all external APIs for ${UNLOCK_MINUTES} minutes.</p>
        <p style="color:#62727a;font-size:13px;">If you did not expect this, ignore this email.</p>
      `,
    });

    // In mock mode nothing is actually delivered, so surface the link for testing.
    if (sent && sent.simulated) {
      emailSimulated = true;
      console.log(`[DEVELOPER APPROVAL] Approve link: ${link}`);
    }
  } catch (err) {
    console.error("[DEVELOPER APPROVAL] Email error:", err.message);
    return res.status(502).json({
      message: "Could not send the approval email. Check the email settings and try again.",
    });
  }

  await logActivity(req, {
    actor: { type: "landlady", id: req.landlady.id },
    action: "settings.developer_approval.requested",
    description: "Requested developer approval to change external API settings.",
    target: "External API approval",
  });

  return res.json({
    ...developerApproval.getStatus(),
    message: "Approval request sent to the developer.",
    emailSimulated,
  });
};

exports.lock = async (req, res) => {
  developerApproval.lock();

  await logActivity(req, {
    actor: { type: "landlady", id: req.landlady.id },
    action: "settings.developer_approval.locked",
    description: "Locked external API changes.",
    target: "External API approval",
  });

  return res.json({ ...developerApproval.getStatus(), message: "External APIs locked." });
};

exports.approvePage = async (req, res) => {
  let result;
  try {
    result = developerApproval.approve(req.params.token);
  } catch (err) {
    return res.status(err.status || 400).type("html").send(page("Not approved", err.message));
  }

  if (result.requestedBy && mongoose.isValidObjectId(result.requestedBy)) {
    await logActivity(req, {
      actor: { type: "landlady", id: result.requestedBy },
      action: "settings.developer_approval.approved",
      description: `Developer approved external API changes. External APIs unlocked for ${UNLOCK_MINUTES} minutes.`,
      target: "External API approval",
    });
  }

  const until = new Date(result.unlockedUntil).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
  });

  return res.type("html").send(
    page(
      "Approved",
      `External APIs are unlocked until ${until}. The admin can now turn them OFF or edit their credentials. You can close this tab.`
    )
  );
};

function page(title, message) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - Emerita</title>
<style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f2f6f5;color:#17252d;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}main{background:#fff;border:1px solid #dce4e6;border-radius:8px;padding:32px;max-width:460px;box-shadow:0 1px 3px rgba(0,0,0,.06)}h1{font-size:20px;margin:0 0 12px}p{font-size:14px;line-height:1.6;color:#62727a;margin:0}</style>
</head><body><main><h1>${title}</h1><p>${message}</p></main></body></html>`;
}
