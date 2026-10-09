const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const Tenant = require("../models/Tenant");
const sendEmail = require("../utils/sendEmail");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Build the Reset Password email HTML template
// ─────────────────────────────────────────────────────────────────────────────
const resetEmailTemplate = (firstName, code) => `
  <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; border: 1px solid #e5e7eb; border-radius: 8px;">
    <h2 style="color: #1f2937; margin-bottom: 8px;">Hello, ${firstName}!</h2>
    <p style="color: #4b5563; margin-bottom: 24px;">
      You requested to reset your password for your <strong>Emerita Boardinghouse</strong> account.
    </p>
    <p style="color: #6b7280; font-size: 14px; text-align: center; margin-bottom: 16px;">
      Here is your verification code:
    </p>
    <div style="background: #f9fafb; border: 1px dashed #d1d5db; border-radius: 6px; padding: 12px; font-family: monospace; font-size: 24px; font-weight: bold; color: #374151; text-align: center; letter-spacing: 4px; margin-bottom: 24px;">
      ${code}
    </div>
    <p style="color: #ef4444; font-size: 14px; font-weight: bold;">
      This code is valid for 15 minutes.
    </p>
    <p style="color: #6b7280; font-size: 14px; margin-top: 16px;">
      If you did not request this, please ignore this email or contact support.
    </p>
  </div>
`;

// ─────────────────────────────────────────────────────────────────────────────
// T-006a | POST /api/tenant/auth/verify-reset-code
// Validates a reset code without consuming it.
// Frontend calls this first; only on 200 does it proceed to reset-password page.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/verify-reset-code", async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ message: "Verification code is required." });
    }

    const resetTokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const tenant = await Tenant.findOne({
      resetTokenHash,
      resetTokenExpires: { $gt: new Date() },
    });

    if (!tenant) {
      return res.status(400).json({ message: "Invalid or expired code. Please request a new one." });
    }

    // Valid — do NOT clear it yet; reset-password will consume it
    return res.status(200).json({ message: "Code verified. You may now set a new password." });
  } catch (err) {
    console.error("[VERIFY RESET CODE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// T-005 | POST /api/tenant/auth/forgot-password
// Tenant enters: email
// ─────────────────────────────────────────────────────────────────────────────

router.post("/forgot-password", async (req, res) => {
  try {
    const { email, emailOrPhone } = req.body;
    const input = (email || emailOrPhone || "").trim().toLowerCase();

    if (!input) {
      return res.status(400).json({ message: "Email address is required." });
    }

    // Find the tenant by email only
    const tenant = await Tenant.findOne({ email: input });

    if (!tenant) {
      return res.status(404).json({ message: "No registered account found with that email address." });
    }

    // Generate a secure 6-digit verification code
    const resetToken = crypto.randomInt(100000, 1000000).toString();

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

    // Send reset email with just the code
    await sendEmail({
      to: tenant.email,
      subject: "Your Password Reset Code - Emerita Boardinghouse",
      html: resetEmailTemplate(tenant.firstName, resetToken),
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
