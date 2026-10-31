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
 * @returns {Promise<Object>} Resolves when sent or simulated successfully
 */
const sendEmail = async ({ to, subject, html }) => {
  const isKillSwitchActive = !isEnabled("email_service");
  const isConfigMissing = !process.env.EMAIL_USER || !process.env.EMAIL_PASS || process.env.EMAIL_USER.trim() === "";

  // ── Graceful Fallback / Mock Mode ─────────────────────────────────────────
  if (isKillSwitchActive || isConfigMissing) {
    const reason = isKillSwitchActive
      ? "[KILL SWITCH ACTIVE] External email_service is disabled"
      : "[MOCK MODE] EMAIL_USER / EMAIL_PASS is empty in .env";

    // Extract OTP if present in the HTML template for quick developer convenience
    const otpMatch = html && html.match(/<span[^>]*font-size:\s*40px[^>]*>([0-9]{6})<\/span>/);
    const otpNotice = otpMatch ? ` >>> [DEVELOPER OTP: ${otpMatch[1]}] <<<` : "";

    console.log(`\n======================================================`);
    console.log(`✉️  ${reason}`);
    console.log(`   To:      ${to}`);
    console.log(`   Subject: ${subject}${otpNotice}`);
    console.log(`======================================================\n`);

    return {
      success: true,
      simulated: true,
      message: `${reason}. Email simulated successfully.`,
    };
  }

  // ── Real Gmail SMTP Delivery ──────────────────────────────────────────────
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  const mailOptions = {
    from: `"Emerita Boardinghouse" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
  };

  const info = await transporter.sendMail(mailOptions);
  return info;
};

module.exports = sendEmail;
