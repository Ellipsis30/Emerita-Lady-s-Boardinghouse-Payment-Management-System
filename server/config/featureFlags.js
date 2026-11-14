// ============================================================
// server/config/featureFlags.js
// ── FEATURE FLAGS / API KILL SWITCH ──────────────────────────
//
// Each flag controls a group of tenant-facing API routes.
// When a flag is set to FALSE, the route returns a friendly
// "feature disabled" message (503) instead of running.
//
// HOW TO TOGGLE:
//   • Via Admin UI  → Technical Settings panel (recommended)
//   • Via API       → POST /api/admin/feature-flags
//   • Manually      → Edit server/data/featureFlags.json
//     (server reads that file on every request, no restart needed)
// ============================================================

const fs   = require("fs");
const path = require("path");

// ── Where the persisted ON/OFF state lives ───────────────────
const DATA_DIR  = path.join(__dirname, "..", "data");
const FLAGS_FILE = path.join(DATA_DIR, "featureFlags.json");

// ── Default values (used when the JSON file doesn't exist yet)
const DEFAULTS = {
  // T-015: Room reservation flow
  reservation: true,

  // T-016: QR code payment generation + demo checkout confirm
  qr_payment: true,

  // T-017: Cash payment notice submission
  cash_notice: true,

  // T-018: Digital payment receipt upload + proof submission
  digital_payment: true,

  // T-020 / T-021: Tenant receipt history + single receipt view
  receipt_history: true,

  // T-011: Tenant notification log
  tenant_notifications: true,

  // ── EXTERNAL APIs (Kill Switches) ──
  // External API: Google reCAPTCHA v2 / v3 verification
  recaptcha: true,

  // External API: Gmail SMTP / Nodemailer email delivery
  email_service: true,

  // External API: Google Calendar integration & sync
  google_calendar: true,

  // External API: Cloudinary Cloud Storage
  cloudinary: true,

  // External API: OCR.space Receipt Data Extraction
  ocr_space: true,

  // External API: Google Sign-In (OAuth 2.0)
  google_auth: true,

  // External API: Stripe Card Payment Gateway
  stripe: true,

  // External API: OpenStreetMap tile layer for the future boardinghouse map
  openstreetmap: false,
};

// ── Human-readable label for each flag (used in the admin UI) ─
const LABELS = {
  reservation:          "Room Reservation (T-015)",
  qr_payment:           "QR / Digital Payment (T-016)",
  cash_notice:          "Cash Notice (T-017)",
  digital_payment:      "Receipt Upload & Proof (T-018)",
  receipt_history:      "Receipt History (T-020 / T-021)",
  tenant_notifications: "Tenant Notifications (T-011)",

  // External APIs
  recaptcha:            "Google reCAPTCHA Verification (External API)",
  email_service:        "Gmail SMTP Email Delivery (External API)",
  google_calendar:      "Google Calendar Integration & Sync (External API)",
  cloudinary:           "Cloudinary Cloud Storage (External API)",
  ocr_space:            "OCR.space Receipt Data Extraction (External API)",
  google_auth:          "Google Sign-In OAuth 2.0 (External API)",
  stripe:               "Stripe Card Payment Gateway (External API)",
  openstreetmap:        "OpenStreetMap Map Display (External API)",
};

// External API flags: turning one OFF, or editing its credentials,
// needs developer approval. Internal flags stay freely togglable.
const EXTERNAL_FLAGS = [
  "recaptcha",
  "email_service",
  "google_calendar",
  "cloudinary",
  "ocr_space",
  "google_auth",
  "stripe",
  "openstreetmap",
];

function isExternalFlag(flagName) {
  return EXTERNAL_FLAGS.includes(flagName);
}

// ─────────────────────────────────────────────────────────────
// Read the current flags from disk.
// Falls back to DEFAULTS if the file is missing or corrupted.
//
// Cached in memory: isEnabled() is called several times per request,
// so re-reading + parsing the JSON on every call was pure overhead.
// Admin writes refresh the cache immediately.
// ─────────────────────────────────────────────────────────────
let cachedFlags = null;
let cacheLoadedAt = 0;
const CACHE_TTL_MS = 1000;

function readFlags() {
  const now = Date.now();
  // shortcut: manual edits to the JSON can take up to 1s to appear; admin writes are instant.
  if (cachedFlags && now - cacheLoadedAt < CACHE_TTL_MS) {
    return { ...cachedFlags };
  }

  try {
    if (fs.existsSync(FLAGS_FILE)) {
      const raw = fs.readFileSync(FLAGS_FILE, "utf8");
      cachedFlags = { ...DEFAULTS, ...JSON.parse(raw) };
      cacheLoadedAt = now;
      return { ...cachedFlags };
    }
  } catch (err) {
    console.error("[FEATURE FLAGS] Could not read flags file, using defaults:", err.message);
  }
  cachedFlags = { ...DEFAULTS };
  cacheLoadedAt = now;
  return { ...cachedFlags };
}

// ─────────────────────────────────────────────────────────────
// Persist flags to disk so they survive server restarts.
// ─────────────────────────────────────────────────────────────
function writeFlags(flags) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(FLAGS_FILE, JSON.stringify(flags, null, 2), "utf8");
    cachedFlags = { ...DEFAULTS, ...flags };
    cacheLoadedAt = Date.now();
  } catch (err) {
    console.error("[FEATURE FLAGS] Could not save flags file:", err.message);
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────
// isEnabled(flagName) → boolean
//   Call this anywhere to check if a feature is ON.
//   Re-reads from disk every time so changes take effect
//   instantly without a server restart.
// ─────────────────────────────────────────────────────────────
function isEnabled(flagName) {
  const flags = readFlags();
  // If the flag doesn't exist in the file, default to TRUE (safe)
  return flags[flagName] !== false;
}

module.exports = {
  readFlags,
  writeFlags,
  isEnabled,
  isExternalFlag,
  EXTERNAL_FLAGS,
  DEFAULTS,
  LABELS,
};
