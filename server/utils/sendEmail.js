const nodemailer = require("nodemailer");

/**
 * Sends an email using Gmail (configured via .env).
 *
 * @param {Object} options
 * @param {string} options.to      - Recipient email address
 * @param {string} options.subject - Email subject line
 * @param {string} options.html    - HTML body of the email
 * @returns {Promise} Resolves when the email is sent successfully
 */
const sendEmail = async ({ to, subject, html }) => {
  // Create a Gmail transporter using App Password credentials from .env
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

  await transporter.sendMail(mailOptions);
};

module.exports = sendEmail;
