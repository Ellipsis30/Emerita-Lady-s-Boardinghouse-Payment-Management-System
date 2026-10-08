const express = require("express");
const bcrypt = require("bcrypt");
const Tenant = require("../models/Tenant");
const authTenant = require("../middleware/authTenant");

const router = express.Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/tenant/profile - View registered email address
router.get("/", authTenant, async (req, res) => {
  try {
    const tenant = await Tenant.findById(req.tenant.id).select("email");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    return res.status(200).json({ email: tenant.email });
  } catch (err) {
    console.error("[TENANT PROFILE VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

// PATCH /api/tenant/profile - Update registered email address
router.patch("/", authTenant, async (req, res) => {
  try {
    const body = req.body || {};
    const hasEmail = Object.prototype.hasOwnProperty.call(body, "email");

    if (!hasEmail) {
      return res.status(400).json({ message: "Provide an email address to update." });
    }

    const tenant = await Tenant.findById(req.tenant.id).select("email password");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    if (typeof body.email !== "string") {
      return res.status(400).json({ message: "A valid email address is required." });
    }

    const email = body.email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ message: "A valid email address is required." });
    }

    if (email === tenant.email) {
      return res.status(200).json({
        message: "Email address is unchanged.",
        email: tenant.email,
      });
    }

    if (typeof body.currentPassword !== "string" || !body.currentPassword) {
      return res.status(400).json({ message: "Current password is required to change your email." });
    }

    const passwordMatches = await bcrypt.compare(body.currentPassword, tenant.password);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Current password is incorrect." });
    }

    const existingEmail = await Tenant.findOne({
      email,
      _id: { $ne: tenant._id },
    });
    if (existingEmail) {
      return res.status(409).json({ message: "That email address is already in use." });
    }

    tenant.email = email;
    await tenant.save();

    return res.status(200).json({
      message: "Email updated successfully.",
      email: tenant.email,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "That email address is already in use." });
    }

    console.error("[TENANT PROFILE UPDATE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;