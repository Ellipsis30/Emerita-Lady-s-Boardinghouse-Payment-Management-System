const path = require("path");
const fs = require("fs");
const multer = require("multer");
const Tenant = require("../models/Tenant");
const cloudinary = require("../utils/cloudinary");
const { isEnabled } = require("../config/featureFlags");

const PHONE_PATTERN = /^[0-9+\-() ]{7,20}$/;
const NAME_PATTERN = /^[\p{L} .'-]+$/u;
const MAX_NAME_LENGTH = 50;

// ── Avatar upload (local disk, or Cloudinary when it is configured) ───────────
const AVATAR_DIR = path.join(__dirname, "..", "uploads", "avatars");
fs.mkdirSync(AVATAR_DIR, { recursive: true });

const AVATAR_TYPES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, AVATAR_DIR),
  filename: (req, file, cb) =>
    cb(null, `${req.tenant.id}-${Date.now()}${AVATAR_TYPES[file.mimetype]}`),
});

function uploadAvatar(req, res, next) {
  const useCloudinary = isEnabled("cloudinary") && cloudinary.isConfigured();
  const upload = multer({
    storage: useCloudinary ? multer.memoryStorage() : avatarStorage,
    limits: { fileSize: MAX_AVATAR_SIZE },
    fileFilter: (req, file, cb) => {
      if (AVATAR_TYPES[file.mimetype]) cb(null, true);
      else cb(new Error("Only JPG, PNG, and WebP images are allowed."));
    },
  }).single("avatar");

  upload(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        message:
          err.code === "LIMIT_FILE_SIZE"
            ? "Image is too large. Maximum size is 2 MB."
            : err.message,
      });
    }
    next();
  });
}

// Removes a previously uploaded local avatar so uploads do not pile up.
// shortcut: old Cloudinary avatars stay in the cloud; store their public_id if storage cleanup is needed.
function removeLocalAvatar(avatar) {
  if (typeof avatar !== "string" || !avatar.startsWith("/uploads/avatars/")) return;
  const file = path.join(AVATAR_DIR, path.basename(avatar));
  fs.unlink(file, () => {});
}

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
    const tenant = await Tenant.findById(req.tenant.id).select(
      "firstName lastName email phone avatar isActive createdAt"
    );
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    return res.status(200).json({
      firstName: tenant.firstName,
      lastName: tenant.lastName,
      email: tenant.email,
      phone: tenant.phone || "",
      avatar: tenant.avatar || null,
      isActive: tenant.isActive,
      memberSince: tenant.createdAt,
    });
  } catch (err) {
    console.error("[TENANT PROFILE VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// PATCH /api/tenant/profile - Update tenant information (firstName, lastName, phone)
exports.updateProfile = async (req, res) => {
  try {
    const body = req.body || {};
    const hasEmail = Object.prototype.hasOwnProperty.call(body, "email");
    const hasFirstName = Object.prototype.hasOwnProperty.call(body, "firstName");
    const hasLastName = Object.prototype.hasOwnProperty.call(body, "lastName");
    const hasPhone = Object.prototype.hasOwnProperty.call(body, "phone");

    // Email is the login identity, so it is never editable from the profile.
    if (hasEmail) {
      return res.status(400).json({ message: "Email addresses can't be changed here. Contact the landlady if yours is wrong." });
    }

    if (!hasFirstName && !hasLastName && !hasPhone) {
      return res.status(400).json({ message: "Provide at least one field to update (firstName, lastName, or phone)." });
    }

    const tenant = await Tenant.findById(req.tenant.id).select("firstName lastName email phone avatar");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    // ── First Name ──
    if (hasFirstName) {
      const firstName = (body.firstName || "").trim();
      if (!firstName) {
        return res.status(400).json({ message: "First name cannot be empty." });
      }
      if (firstName.length > MAX_NAME_LENGTH) {
        return res.status(400).json({ message: `First name must be ${MAX_NAME_LENGTH} characters or fewer.` });
      }
      if (!NAME_PATTERN.test(firstName)) {
        return res.status(400).json({ message: "First name can only contain letters, spaces, periods, hyphens, and apostrophes." });
      }
      tenant.firstName = firstName;
    }

    // ── Last Name ──
    if (hasLastName) {
      const lastName = (body.lastName || "").trim();
      if (!lastName) {
        return res.status(400).json({ message: "Last name cannot be empty." });
      }
      if (lastName.length > MAX_NAME_LENGTH) {
        return res.status(400).json({ message: `Last name must be ${MAX_NAME_LENGTH} characters or fewer.` });
      }
      if (!NAME_PATTERN.test(lastName)) {
        return res.status(400).json({ message: "Last name can only contain letters, spaces, periods, hyphens, and apostrophes." });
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

    await tenant.save();

    return res.status(200).json({
      message: "Profile updated successfully.",
      firstName: tenant.firstName,
      lastName: tenant.lastName,
      email: tenant.email,
      phone: tenant.phone || "",
      avatar: tenant.avatar || null,
    });
  } catch (err) {
    console.error("[TENANT PROFILE UPDATE ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// PATCH /api/tenant/profile/avatar - Upload or replace the tenant's photo
exports.updateAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Choose an image to upload." });
    }

    const tenant = await Tenant.findById(req.tenant.id).select("avatar");
    if (!tenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    let avatar;
    if (isEnabled("cloudinary") && cloudinary.isConfigured()) {
      const { url } = await cloudinary.uploadReceipt({
        buffer: req.file.buffer,
        filePath: req.file.path,
        fileName: req.file.originalname,
        folder: "emerita/avatars",
      });
      avatar = url;
      if (req.file.path && fs.existsSync(req.file.path)) {
        fs.unlink(req.file.path, () => {});
      }
    } else {
      avatar = `/uploads/avatars/${req.file.filename}`;
    }

    const oldAvatar = tenant.avatar;
    const updatedTenant = await Tenant.findByIdAndUpdate(
      req.tenant.id,
      { $set: { avatar } },
      { new: true }
    ).select("avatar");

    if (!updatedTenant) {
      return res.status(404).json({ message: "Tenant account not found." });
    }

    removeLocalAvatar(oldAvatar);

    return res.status(200).json({ message: "Avatar updated successfully.", avatar: updatedTenant.avatar });
  } catch (err) {
    console.error("[TENANT AVATAR UPDATE ERROR]", err);
    return res.status(500).json({ message: "Could not update your avatar. Please try again." });
  }
};

exports.uploadAvatar = uploadAvatar;
