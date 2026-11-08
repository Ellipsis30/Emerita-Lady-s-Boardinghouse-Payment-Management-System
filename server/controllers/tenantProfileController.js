const bcrypt = require("bcrypt");
const Tenant = require("../models/Tenant");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+\-() ]{7,20}$/;

function normalizePhone(value) {
  if (typeof value !== "string") {
    return { error: "Phone number must be text." };
  }

  const phone = value.trim();
  if (!phone) return { phone: "" };

  const digits = phone.replace(/\D/g, "");
  if (!PHONE_PATTERN.test(phone) || digits.length < 7 || digits.length > 15) {
    return { error: "Enter a valid phone number (7–15 digits)." };
  }

  return { phone };
}

// GET /api/tenant/profile - View tenant information
exports.getProfile = async (req, res) => {
  try {
    const tenant = await Tenant.findById(req.tenant.id).select("firstName lastName email phone createdAt");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    return res.status(200).json({
      firstName: tenant.firstName,
      lastName: tenant.lastName,
      email: tenant.email,
      phone: tenant.phone || "",
      memberSince: tenant.createdAt,
    });
  } catch (err) {
    console.error("[TENANT PROFILE VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// PATCH /api/tenant/profile - Update tenant information (firstName, lastName, email, phone)
exports.updateProfile = async (req, res) => {
  try {
    const body = req.body || {};
    const hasEmail = Object.prototype.hasOwnProperty.call(body, "email");
    const hasFirstName = Object.prototype.hasOwnProperty.call(body, "firstName");
    const hasLastName = Object.prototype.hasOwnProperty.call(body, "lastName");
    const hasPhone = Object.prototype.hasOwnProperty.call(body, "phone");

    if (!hasEmail && !hasFirstName && !hasLastName && !hasPhone) {
      return res.status(400).json({ message: "Provide at least one field to update (firstName, lastName, email, or phone)." });
    }

    const tenant = await Tenant.findById(req.tenant.id).select("firstName lastName email phone password");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    // Track what changed
    let emailChanged = false;

    // ── First Name ──
    if (hasFirstName) {
      const firstName = (body.firstName || "").trim();
      if (!firstName) {
        return res.status(400).json({ message: "First name cannot be empty." });
      }
      tenant.firstName = firstName;
    }

    // ── Last Name ──
    if (hasLastName) {
      const lastName = (body.lastName || "").trim();
      if (!lastName) {
        return res.status(400).json({ message: "Last name cannot be empty." });
      }
      tenant.lastName = lastName;
    }

    // ── Phone (optional contact number for reminders) ──
    if (hasPhone) {
      const phoneResult = normalizePhone(body.phone);
      if (phoneResult.error) {
        return res.status(400).json({ message: phoneResult.error });
      }
      tenant.phone = phoneResult.phone;
    }

    // ── Email (requires password confirmation) ──
    if (hasEmail) {
      if (typeof body.email !== "string") {
        return res.status(400).json({ message: "A valid email address is required." });
      }

      const email = body.email.trim().toLowerCase();
      if (!EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ message: "A valid email address is required." });
      }

      if (email !== tenant.email) {
        // Password required only when email actually changes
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
        emailChanged = true;
      }
    }

    await tenant.save();

    return res.status(200).json({
      message: emailChanged
        ? "Profile updated successfully. Email has been changed."
        : "Profile updated successfully.",
      firstName: tenant.firstName,
      lastName: tenant.lastName,
      email: tenant.email,
      phone: tenant.phone || "",
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "That email address is already in use." });
    }

    console.error("[TENANT PROFILE UPDATE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};
