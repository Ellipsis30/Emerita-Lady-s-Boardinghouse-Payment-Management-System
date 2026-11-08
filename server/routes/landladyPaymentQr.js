const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const PaymentQrSettings = require("../models/PaymentQrSettings");
const authLandlady = require("../middleware/authLandlady");
const authTenant = require("../middleware/authTenant");
const logActivity = require("../utils/logActivity");
const cloudinary = require("../utils/cloudinary");
const { isEnabled } = require("../config/featureFlags");

const router = express.Router();

// ── File upload configuration ────────────────────────────────────────────────
const QR_DIR = path.join(__dirname, "..", "uploads", "qrcodes");
fs.mkdirSync(QR_DIR, { recursive: true });

const ALLOWED_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, QR_DIR),
  filename: (req, file, cb) => {
    const ext = ALLOWED_MIME[file.mimetype] || ".png";
    const name = `${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e4)}${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage: isEnabled("cloudinary") && cloudinary.isConfigured() ? multer.memoryStorage() : storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, and WebP images are allowed."));
    }
  },
});

const cpUpload = upload.fields([
  { name: "gcashQr", maxCount: 1 },
  { name: "mayaQr", maxCount: 1 },
]);

// Helper to ensure a settings document exists
async function getOrCreateSettings() {
  let settings = await PaymentQrSettings.findOne();
  if (!settings) {
    settings = await PaymentQrSettings.create({
      gcashQrUrl: "",
      gcashAccountName: "Emerita M.",
      gcashAccountNumber: "",
      mayaQrUrl: "",
      mayaAccountName: "Emerita M.",
      mayaAccountNumber: "",
      instructions: "Scan the QR code using your GCash or Maya app, or send directly to the mobile number. Make sure to save a screenshot of the confirmed payment receipt to upload in Step 2.",
    });
  }
  return settings;
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/payment-qr
// Fetch current payment QR codes and e-wallet settings for admin
// ─────────────────────────────────────────────────────────────────────────────
router.get("/payment-qr", authLandlady, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.status(200).json({ settings });
  } catch (err) {
    console.error("[LANDLADY PAYMENT QR GET ERROR]", err);
    return res.status(500).json({ message: "Failed to load payment QR settings." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/landlady/payment-qr
// Upload or update GCash / Maya QR codes and account details
// ─────────────────────────────────────────────────────────────────────────────
router.post("/payment-qr", authLandlady, (req, res) => {
  cpUpload(req, res, async (err) => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? "Image file is too large (max 5 MB)." : err.message;
      return res.status(400).json({ message: msg });
    }

    try {
      const settings = await getOrCreateSettings();
      const body = req.body || {};

      // Handle GCash text fields
      if (typeof body.gcashAccountName === "string") settings.gcashAccountName = body.gcashAccountName.trim();
      if (typeof body.gcashAccountNumber === "string") settings.gcashAccountNumber = body.gcashAccountNumber.trim();

      // Handle Maya text fields
      if (typeof body.mayaAccountName === "string") settings.mayaAccountName = body.mayaAccountName.trim();
      if (typeof body.mayaAccountNumber === "string") settings.mayaAccountNumber = body.mayaAccountNumber.trim();

      // Handle instructions
      if (typeof body.instructions === "string") settings.instructions = body.instructions.trim();

      // Handle GCash QR image upload
      if (req.files && req.files.gcashQr && req.files.gcashQr[0]) {
        const file = req.files.gcashQr[0];
        if (isEnabled("cloudinary") && cloudinary.isConfigured() && file.buffer) {
          const { url } = await cloudinary.uploadReceipt({
            buffer: file.buffer,
            fileName: file.originalname,
            folder: "emerita/payment-qrs",
          });
          settings.gcashQrUrl = url;
        } else if (file.filename) {
          settings.gcashQrUrl = `/uploads/qrcodes/${file.filename}`;
        }
      }

      // Handle Maya QR image upload
      if (req.files && req.files.mayaQr && req.files.mayaQr[0]) {
        const file = req.files.mayaQr[0];
        if (isEnabled("cloudinary") && cloudinary.isConfigured() && file.buffer) {
          const { url } = await cloudinary.uploadReceipt({
            buffer: file.buffer,
            fileName: file.originalname,
            folder: "emerita/payment-qrs",
          });
          settings.mayaQrUrl = url;
        } else if (file.filename) {
          settings.mayaQrUrl = `/uploads/qrcodes/${file.filename}`;
        }
      }

      if (req.landlady && req.landlady.id) {
        settings.updatedBy = req.landlady.id;
      }

      await settings.save();

      await logActivity(req, {
        actor: { type: "landlady", id: req.landlady ? req.landlady.id : null },
        action: "settings.updated",
        description: "Landlady updated payment QR codes and E-wallet details.",
        target: "Payment QR Settings",
      });

      return res.status(200).json({
        message: "Payment QR codes and details successfully saved and deployed to tenants.",
        settings,
      });
    } catch (saveErr) {
      console.error("[LANDLADY PAYMENT QR POST ERROR]", saveErr);
      return res.status(500).json({ message: "Failed to save payment QR settings." });
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/payment-qr
// Public/Tenant endpoint to fetch active QR codes for payments
// ─────────────────────────────────────────────────────────────────────────────
router.get("/payment-qr", authTenant, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.status(200).json({
      gcash: {
        qrUrl: settings.gcashQrUrl || "",
        accountName: settings.gcashAccountName || "Emerita M.",
        accountNumber: settings.gcashAccountNumber || "",
      },
      maya: {
        qrUrl: settings.mayaQrUrl || "",
        accountName: settings.mayaAccountName || "Emerita M.",
        accountNumber: settings.mayaAccountNumber || "",
      },
      instructions: settings.instructions,
    });
  } catch (err) {
    console.error("[TENANT PAYMENT QR GET ERROR]", err);
    return res.status(500).json({ message: "Failed to load payment QR code details." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/payment-qr
// Public/Tenant endpoint to fetch active QR codes for payments
// ─────────────────────────────────────────────────────────────────────────────
router.get("/payment-qr", authTenant, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.status(200).json({
      gcash: {
        qrUrl: settings.gcashQrUrl || "",
        accountName: settings.gcashAccountName || "Emerita M.",
        accountNumber: settings.gcashAccountNumber || "",
      },
      maya: {
        qrUrl: settings.mayaQrUrl || "",
        accountName: settings.mayaAccountName || "Emerita M.",
        accountNumber: settings.mayaAccountNumber || "",
      },
      instructions: settings.instructions,
    });
  } catch (err) {
    console.error("[TENANT PAYMENT QR GET ERROR]", err);
    return res.status(500).json({ message: "Failed to load payment QR code details." });
  }
});

module.exports = router;

