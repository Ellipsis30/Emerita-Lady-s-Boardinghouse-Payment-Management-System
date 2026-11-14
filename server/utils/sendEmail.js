const nodemailer = require("nodemailer");
const { isEnabled } = require("../config/featureFlags");

/**
 * Sends an email using Gmail (configured via .env).
 *
 * Supports Graceful Fallback / Mock Mode:
 *   1. If `email_service` kill switch is turned OFF in technical settings.
 *   2. If `EMAIL_USER` or `EMAIL_PASS` in .env is empty ("") or not set.
 * In either case, the email is not dropped; instead, it is safely simulated
 * and logged in the terminal (with OTP / reset links visible for testing).
 *
 * @param {Object} options
 * @param {string} options.to      - Recipient email address
 * @param {string} options.subject - Email subject line
 * @param {string} options.html    - HTML body of the email
 * @param {boolean} options.bypassKillSwitch - Send even when email_service is OFF
 *   (used by developer approval: turning email OFF must not block its own approval)
 * @returns {Promise<Object>} Resolves when sent or simulated successfully
 */
// One transporter for the process — creating a new SMTP connection per email
// adds a full TLS handshake to every OTP/reminder and exhausts Gmail limits.
let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    });
  }
  return transporter;
}

// Called after runtime credentials change so the next email uses them.
function resetTransporter() {
  transporter = null;
}

const sendEmail = async ({ to, subject, html, bypassKillSwitch = false }) => {
  const isKillSwitchActive = !bypassKillSwitch && !isEnabled("email_service");
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  const isConfigMissing = !user || !pass || user.trim() === "" || pass.trim() === "";

  // ── Graceful Fallback / Mock Mode ─────────────────────────────────────────
  if (isKillSwitchActive || isConfigMissing) {
    const reason = isKillSwitchActive
      ? "[KILL SWITCH ACTIVE] External email_service is disabled"
      : "[MOCK MODE] EMAIL_USER / EMAIL_PASS is empty in .env";

    // Never print OTPs or recipient addresses in production logs.
    if (process.env.NODE_ENV !== "production") {
      const otpMatch = html && html.match(/<span[^>]*font-size:\s*40px[^>]*>([0-9]{6})<\/span>/);
      const otpNotice = otpMatch ? ` >>> [DEVELOPER OTP: ${otpMatch[1]}] <<<` : "";

      console.log(`\n======================================================`);
      console.log(`✉️  ${reason}`);
      console.log(`   To:      ${to}`);
      console.log(`   Subject: ${subject}${otpNotice}`);
      console.log(`======================================================\n`);
    } else {
      console.warn(`[EMAIL] ${reason}. Email simulated.`);
    }

    return {
      success: true,
      simulated: true,
      message: `${reason}. Email simulated successfully.`,
    };
  }

  // ── Real Gmail SMTP Delivery ──────────────────────────────────────────────
  const mailOptions = {
    from: `"Emerita Boardinghouse" <${user}>`,
    to,
    subject,
    html,
  };

  const info = await getTransporter().sendMail(mailOptions);
  return info;
};

sendEmail.resetTransporter = resetTransporter;

module.exports = sendEmail;
