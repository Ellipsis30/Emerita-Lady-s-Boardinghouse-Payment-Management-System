const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const Tenant = require("../models/Tenant");
const sendEmail = require("../utils/sendEmail");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Build the Reset Password email HTML template
// ─────────────────────────────────────────────────────────────────────────────
const resetEmailTemplate = (firstName, resetLink, token) => `
  <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; border: 1px solid #e5e7eb; border-radius: 8px;">
    <h2 style="color: #1f2937; margin-bottom: 8px;">Hello, ${firstName}!</h2>
    <p style="color: #4b5563; margin-bottom: 24px;">
      You requested to reset your password for your <strong>Emerita Boardinghouse</strong> account.
    </p>
    <div style="background: #f3f4f6; border-radius: 8px; padding: 24px; text-align: center; margin-bottom: 24px;">
      <p style="color: #111827; margin-bottom: 16px; font-weight: bold;">Click the button below to reset your password:</p>
      <a href="${resetLink}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: bold; font-size: 16px;">Reset Password</a>
    </div>
    <p style="color: #6b7280; font-size: 14px; text-align: center; margin-bottom: 16px;">
      Or use this security token manually:
    </p>
    <div style="background: #f9fafb; border: 1px dashed #d1d5db; border-radius: 6px; padding: 12px; font-family: monospace; font-size: 14px; color: #374151; word-break: break-all; text-align: center; margin-bottom: 24px;">
      ${token}
    </div>
    <p style="color: #ef4444; font-size: 14px; font-weight: bold;">
      This link and token are valid for 15 minutes and can only be used once.
    </p>
    <p style="color: #6b7280; font-size: 14px; margin-top: 16px;">
      If you did not request this, please ignore this email or contact support.
    </p>
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
    <p style="color: #9ca3af; font-size: 12px; text-align: center;">
      Emerita Lady's Boardinghouse &mdash; Payment Management System
    </p>
  </div>
`;

// ─────────────────────────────────────────────────────────────────────────────
// T-005 | POST /api/tenant/auth/forgot-password
// Tenant enters: email or phone
// ─────────────────────────────────────────────────────────────────────────────
router.post("/forgot-password", async (req, res) => {
  try {
    const { emailOrPhone } = req.body;

    if (!emailOrPhone) {
      return res.status(400).json({ message: "Email or phone number is required." });
    }

    const cleanedInput = emailOrPhone.trim().toLowerCase();

    // Find the tenant by email or phone
    const tenant = await Tenant.findOne({
      $or: [
        { email: cleanedInput },
        { phone: emailOrPhone.trim() }
      ]
    });

    if (!tenant) {
      return res.status(404).json({ message: "No registered account found with that email or phone number." });
    }

    // Generate a secure, random token (32 bytes = 64 hex characters)
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Hash the token using sha256 to save in the database
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    // Set expiration time to 15 minutes from now
    const resetTokenExpires = new Date(Date.now() + 15 * 60 * 1000);

    // Save token hash and expiration to tenant
    tenant.resetTokenHash = resetTokenHash;
    tenant.resetTokenExpires = resetTokenExpires;
    await tenant.save();

    // Create reset link - pointing to frontend client URL
    const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
    const resetLink = `${clientUrl}/reset-password?token=${resetToken}`;

    // Send reset email
    await sendEmail({
      to: tenant.email,
      subject: "Reset your Emerita Boardinghouse password",
      html: resetEmailTemplate(tenant.firstName, resetLink, resetToken),
    });

    return res.status(200).json({
      message: `A secure password reset link has been emailed to ${tenant.email}.`,
      ...(process.env.NODE_ENV === "test" ? { token: resetToken } : {}),
    });
  } catch (err) {
    console.error("[FORGOT PASSWORD ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// T-006 | POST /api/tenant/auth/reset-password
// Tenant enters: token, newPassword
// ─────────────────────────────────────────────────────────────────────────────
router.post("/reset-password", async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ message: "Token and new password are required." });
    }

    // Hash the incoming token to match what's stored in the database
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    // Find tenant with matching token and make sure it has not expired
    const tenant = await Tenant.findOne({
      resetTokenHash,
      resetTokenExpires: { $gt: new Date() },
    });

    if (!tenant) {
      return res.status(400).json({ message: "Invalid or expired password reset token." });
    }

    // Hash the new password (10 salt rounds to match register/login)
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Save the new password and clear the reset token fields (single-use)
    tenant.password = hashedPassword;
    tenant.resetTokenHash = null;
    tenant.resetTokenExpires = null;
    await tenant.save();

    return res.status(200).json({
      message: "Password has been reset successfully. You can now log in with your new password.",
    });
  } catch (err) {
    console.error("[RESET PASSWORD ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;
