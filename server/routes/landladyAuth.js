
const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const Landlady = require("../models/Landlady");
const verifyRecaptcha = require("../middleware/verifyRecaptcha");

router.post("/login", verifyRecaptcha, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const landlady = await Landlady.findOne({ email: email.toLowerCase().trim() });
    if (!landlady) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(password, landlady.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const token = jwt.sign(
      { id: landlady._id, role: "landlady" },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );
    landlady.lastLoginAt = new Date();
    await landlady.save();

    res.status(200).json({
      message: "Login successful.",
      token,
      landlady: { id: landlady._id, name: landlady.fullName, email: landlady.email },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error during login." });
  }
});

router.post("/logout", (req, res) => {
  res.status(200).json({ message: "Logout successful." });
});

module.exports = router;