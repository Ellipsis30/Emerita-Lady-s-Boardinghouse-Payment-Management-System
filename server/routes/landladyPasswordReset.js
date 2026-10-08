// server/routes/landladyPasswordReset.js

const express = require("express");
const router = express.Router();
const Landlady = require("../models/Landlady");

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

    // Matches by email or phone (L-005)
    const landlady = await Landlady.findOne({
      $or: [{ email: trimmedIdentifier }, { phoneNumber: trimmedIdentifier }],
    });

    // NOTE: whether or not `landlady` was found, the response below is identical.
    // This is intentional (see L-005 goal) — do not change this to reveal
    // whether the account exists.

    if (landlady) {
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