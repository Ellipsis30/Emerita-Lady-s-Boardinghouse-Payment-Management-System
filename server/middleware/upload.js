const multer = require("multer");
const path = require("path");
const fs = require("fs");
const cloudinary = require("../utils/cloudinary");

// ─────────────────────────────────────────────────────────────────────────────
// Upload Middleware
//
// MODE A — Cloudinary (when CLOUDINARY_* env vars are set):
//   • File is buffered in memory via multer memoryStorage.
//   • After multer, the buffer is uploaded to Cloudinary.
//   • req.file.cloudinaryUrl  → permanent HTTPS URL (stored in DB)
//   • req.file.cloudinaryId   → Cloudinary public_id (for future deletion)
//
// MODE B — Local Disk Fallback (when Cloudinary is NOT configured):
//   • File is saved to server/uploads/receipts/ exactly as before.
//   • req.file.path / req.file.filename work normally.
//
// The route (tenantDigitalPayment.js) reads req.file.receiptStoragePath
// which is set by this middleware to the correct value regardless of mode.
// ─────────────────────────────────────────────────────────────────────────────

const UPLOAD_DIR = path.join(__dirname, "..", "uploads", "receipts");

const ALLOWED = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
};
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

const fileFilter = (req, file, cb) => {
  if (ALLOWED[file.mimetype]) cb(null, true);
  else cb(new Error("Only JPG, PNG, and PDF files are allowed."));
};

// ── Cloudinary Mode (memory storage) ─────────────────────────────────────────
function buildCloudinaryUpload() {
  const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: { fileSize: MAX_SIZE },
  });

  return function uploadReceipt(req, res, next) {
    upload.single("receipt")(req, res, async (err) => {
      if (err) {
        const message =
          err.code === "LIMIT_FILE_SIZE"
            ? "File is too large. Maximum size is 5 MB."
            : err.message;
        return res.status(400).json({ message });
      }

      if (!req.file) return next(); // route will handle the missing file error

      try {
        const { url, publicId } = await cloudinary.uploadReceipt({
          buffer: req.file.buffer,
          fileName: req.file.originalname,
          folder: "emerita/receipts",
        });
        // Attach to req.file for route consumption
        req.file.cloudinaryUrl = url;
        req.file.cloudinaryId = publicId;
        req.file.receiptStoragePath = url; // permanent public URL
        next();
      } catch (uploadErr) {
        console.error("[CLOUDINARY UPLOAD ERROR]", uploadErr.message);
        return res.status(500).json({
          message: "Failed to upload receipt to cloud storage. Please try again.",
        });
      }
    });
  };
}

// ── Local Disk Mode (fallback) ────────────────────────────────────────────────
function buildDiskUpload() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
      const unique = `${req.tenant.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      cb(null, unique + ALLOWED[file.mimetype]);
    },
  });

  const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

  return function uploadReceipt(req, res, next) {
    upload.single("receipt")(req, res, (err) => {
      if (err) {
        const message =
          err.code === "LIMIT_FILE_SIZE"
            ? "File is too large. Maximum size is 5 MB."
            : err.message;
        return res.status(400).json({ message });
      }

      if (req.file) {
        // Provide a consistent field regardless of mode
        req.file.receiptStoragePath = path.posix.join("uploads", "receipts", req.file.filename);
      }

      next();
    });
  };
}

const { isEnabled } = require("../config/featureFlags");

// Instantiate both handlers so switching is instantaneous on every request
const cloudinaryUpload = buildCloudinaryUpload();
const diskUpload = buildDiskUpload();

function uploadReceipt(req, res, next) {
  const useCloudinary = isEnabled("cloudinary") && cloudinary.isConfigured();
  if (useCloudinary) {
    return cloudinaryUpload(req, res, next);
  }
  return diskUpload(req, res, next);
}

// OCR previews are throwaway scans — keep them entirely in memory (memoryStorage)
// so no file is written to local disk (which avoids triggering live-reload file watchers)
// and without creating unnecessary permanent Cloudinary assets.
const previewMulter = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: MAX_SIZE },
});

function uploadPreview(req, res, next) {
  previewMulter.single("receipt")(req, res, (err) => {
    if (err) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "File is too large. Maximum size is 5 MB."
          : err.message;
      return res.status(400).json({ message });
    }
    next();
  });
}

module.exports = uploadReceipt;
module.exports.uploadPreview = uploadPreview;
