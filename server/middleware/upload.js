const multer = require("multer");
const path = require("path");
const fs = require("fs");

const UPLOAD_DIR = path.join(__dirname, "..", "uploads", "receipts");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
};
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const unique = `${req.tenant.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, unique + ALLOWED[file.mimetype]);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED[file.mimetype]) cb(null, true);
  else cb(new Error("Only JPG, PNG, and PDF files are allowed."));
};

const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

// Use AFTER authTenant (the filename needs req.tenant.id).
// The form field must be named "receipt".
function uploadReceipt(req, res, next) {
  upload.single("receipt")(req, res, (err) => {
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