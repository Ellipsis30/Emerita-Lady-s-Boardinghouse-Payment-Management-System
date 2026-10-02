const express = require("express");
const bcrypt = require("bcrypt");
const Tenant = require("../models/Tenant");
const authTenant = require("../middleware/authTenant");

const router = express.Router();
const PHONE_PATTERN = /^(?:\+?[1-9]\d{9,14}|09\d{9})$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get("/", authTenant, async (req, res) => {
  try {
    const tenant = await Tenant.findById(req.tenant.id).select("email phone");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    return res.status(200).json({ email: tenant.email, phone: tenant.phone });
  } catch (err) {
    console.error("[TENANT PROFILE VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

router.patch("/", authTenant, async (req, res) => {
  try {
    const body = req.body || {};
    const hasEmail = Object.prototype.hasOwnProperty.call(body, "email");
    const hasPhone = Object.prototype.hasOwnProperty.call(body, "phone");

    if (!hasEmail && !hasPhone) {
      return res.status(400).json({ message: "Provide an email or phone number to update." });
    }

    const tenant = await Tenant.findById(req.tenant.id).select("email phone password");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    if (hasEmail) {
      if (typeof body.email !== "string") {
        return res.status(400).json({ message: "A valid email address is required." });
      }

      const email = body.email.trim().toLowerCase();
      if (!EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ message: "A valid email address is required." });
      }

      if (email !== tenant.email) {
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
      }
    }

    if (hasPhone) {
      if (body.phone === null || (typeof body.phone === "string" && !body.phone.trim())) {
        tenant.phone = null;
      } else if (typeof body.phone !== "string" || !PHONE_PATTERN.test(body.phone.trim())) {
        return res.status(400).json({ message: "Enter a valid phone number." });
      } else {
        const phone = body.phone.trim();
        const existingPhone = await Tenant.findOne({
          phone,
          _id: { $ne: tenant._id },
        });
        if (existingPhone) {
          return res.status(409).json({ message: "That phone number is already in use." });
        }

        tenant.phone = phone;
      }
    }

    await tenant.save();
    return res.status(200).json({
      message: "Profile updated successfully.",
      email: tenant.email,
      phone: tenant.phone,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "That email address or phone number is already in use." });
    }

    console.error("[TENANT PROFILE UPDATE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

module.exports = router;