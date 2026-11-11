// server/routes/landladyPasswordReset.js

const express = require("express");
const router = express.Router();
const Landlady = require("../models/Landlady");
const bcrypt = require("bcrypt");

const crypto = require("crypto");
const sendEmail = require("../utils/sendEmail");

// L-005: landlady submits her registered email to start a reset.
// We always return the same generic message, whether or not an account was found,
// so nobody can use this route to guess which emails are registered.
router.post("/forgot-password", async (req, res) => {
  try {
    const { identifier } = req.body;

    if (!identifier || !identifier.trim()) {
      return res.status(400).json({ message: "Please enter your email address." });
    }

    const trimmedIdentifier = identifier.trim().toLowerCase();

    // Matches by email only
    const landlady = await Landlady.findOne({ email: trimmedIdentifier });

    // NOTE: whether or not `landlady` was found, the response below is identical.
    // This is intentional (see L-005 goal) — do not change this to reveal
    // whether the account exists.

        if (landlady) {
      // Generate a random 6-digit code (e.g. "042817")
      const resetCode = crypto.randomInt(100000, 1000000).toString();

      // Hash it before saving — never store the real code in the database
      const resetCodeHash = crypto.createHash("sha256").update(resetCode).digest("hex");

      // Code is valid for 10 minutes
      const resetCodeExpires = new Date(Date.now() + 10 * 60 * 1000);

      landlady.resetCodeHash = resetCodeHash;
      landlady.resetCodeExpires = resetCodeExpires;
      await landlady.save();

      try {
        await sendEmail({
          to: landlady.email,
          subject: "Your Emerita Boardinghouse Password Reset Code",
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; border: 1px solid #e5e7eb; border-radius: 8px;">
              <h2 style="color: #1f2937; margin-bottom: 8px;">Password Reset Request</h2>
              <p style="color: #4b5563; margin-bottom: 24px;">
                Use the code below to reset your password for <strong>Emerita Boardinghouse</strong>.
              </p>
              <div style="background: #f3f4f6; border-radius: 8px; padding: 24px; text-align: center; margin-bottom: 24px;">
                <span style="font-size: 40px; font-weight: bold; letter-spacing: 12px; color: #111827;">${resetCode}</span>
              </div>
              <p style="color: #6b7280; font-size: 14px;">
                This code is valid for <strong>10 minutes</strong>. If you did not request this, you can safely ignore this email.
              </p>
            </div>
          `,
        });
      } catch (emailErr) {
        console.error("[Password Reset] Failed to send email:", emailErr);
        try {
          const cleanup = await Landlady.updateOne(
            { _id: landlady._id, resetCodeHash },
            { $set: { resetCodeHash: null, resetCodeExpires: null } }
          );
          if (cleanup.matchedCount === 0) {
            console.warn("[Password Reset] Failed code was already replaced before cleanup.");
          }
        } catch (cleanupErr) {
          console.error("[Password Reset] Failed to clear undelivered reset code:", cleanupErr);
        }
      }

      console.log(`[Password Reset] Request matched landlady: ${landlady.email}`);
    } else {
      console.log(`[Password Reset] Request for unknown identifier: ${trimmedIdentifier}`);
    }

    return res.status(200).json({
      message: "If an account with that email exists, reset instructions will be sent.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error during password reset request." });
  }
});

router.post("/verify-reset-code", async (req, res) => {
  try {
    const code = typeof req.body.code === "string" ? req.body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ message: "Enter the 6-digit code from your email." });
    }

    const resetCodeHash = crypto.createHash("sha256").update(code).digest("hex");
    const landlady = await Landlady.findOne({
      resetCodeHash,
      resetCodeExpires: { $gt: new Date() },
    }).select("_id");

    if (!landlady) {
      return res.status(400).json({ message: "That code is invalid or expired. Request a new code and try again." });
    }

    return res.status(200).json({ message: "Code verified. You may now continue to reset your password." });
  } catch (err) {
    console.error("[LANDLADY RESET CODE VERIFICATION ERROR]", err);
    return res.status(500).json({ message: "Could not verify the code. Please try again." });
  }
});

router.post("/reset-password", async (req, res) => {
  try {
    const code = typeof req.body.code === "string" ? req.body.code.trim() : "";
    const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";

    if (!/^\d{6}$/.test(code) || !newPassword) {
      return res.status(400).json({ message: "A valid 6-digit code and new password are required." });
    }
    if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
      return res.status(400).json({ message: "Use a password of at least 8 characters and no more than 72 bytes." });
    }

    const resetCodeHash = crypto.createHash("sha256").update(code).digest("hex");
    const now = new Date();
    const landlady = await Landlady.findOne({
      resetCodeHash,
      resetCodeExpires: { $gt: now },
    }).select("_id");

    if (!landlady) {
      return res.status(400).json({ message: "That code is invalid or expired. Request a new code and try again." });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updatedLandlady = await Landlady.findOneAndUpdate(
      {
        _id: landlady._id,
        resetCodeHash,
        resetCodeExpires: { $gt: new Date() },
      },
      {
        $set: { passwordHash },
        $unset: { resetCodeHash: 1, resetCodeExpires: 1 },
      },
      { new: true }
    ).select("_id");

    if (!updatedLandlady) {
      return res.status(400).json({ message: "That code has already been used or expired. Request a new code." });
    }

    return res.status(200).json({
      message: "Password reset successfully. You can now sign in with your new password.",
    });
  } catch (err) {
    console.error("[LANDLADY PASSWORD RESET ERROR]", err);
    return res.status(500).json({ message: "Could not reset the password. Please try again." });
  }
});

module.exports = router;