// server/routes/landladyPasswordReset.js

const express = require("express");
const router = express.Router();
const Landlady = require("../models/Landlady");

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
        // Even if the email fails to send, we still return the generic success
        // message below, so we don't reveal anything about the account's state.
        console.error("[Password Reset] Failed to send email:", emailErr);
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

module.exports = router;