// ============================================================
// server/config/runtimeEnv.js
// Runtime overrides for external API credentials.
//
// Values saved from Technical Settings are persisted to
// server/data/runtimeConfig.json and applied to process.env.
// .env remains the fallback whenever a runtime value is cleared.
// ============================================================

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const CONFIG_FILE = path.join(DATA_DIR, "runtimeConfig.json");

const FIELDS = {
  EMAIL_USER: {
    group: "email",
    label: "Gmail address",
    placeholder: "name@gmail.com",
    secret: false,
  },
  EMAIL_PASS: {
    group: "email",
    label: "Gmail app password",
    secret: true,
  },

  RECAPTCHA_SITE_KEY: {
    group: "recaptcha",
    label: "Site key",
    secret: false,
    public: true,
    hint: "If unset, login pages use the fallback key in shared/js/config.js.",
  },
  RECAPTCHA_SECRET: {
    group: "recaptcha",
    label: "Secret key",
    secret: true,
  },

  GOOGLE_CLIENT_ID: {
    group: "google_auth",
    label: "OAuth client ID",
    secret: false,
    public: true,
  },

  GOOGLE_SERVICE_ACCOUNT_EMAIL: {
    group: "google_calendar",
    label: "Service account email",
    secret: false,
  },
  GOOGLE_PRIVATE_KEY: {
    group: "google_calendar",
    label: "Service account private key",
    secret: true,
    multiline: true,
  },
  GOOGLE_CALENDAR_ID: {
    group: "google_calendar",
    label: "Calendar ID",
    secret: false,
  },

  CLOUDINARY_CLOUD_NAME: {
    group: "cloudinary",
    label: "Cloud name",
    secret: false,
  },
  CLOUDINARY_API_KEY: {
    group: "cloudinary",
    label: "API key",
    secret: false,
  },
  CLOUDINARY_API_SECRET: {
    group: "cloudinary",
    label: "API secret",
    secret: true,
  },

  OCR_SPACE_API_KEY: {
    group: "ocr_space",
    label: "API key",
    secret: true,
  },

  STRIPE_SECRET_KEY: {
    group: "stripe",
    label: "Secret key",
    secret: true,
  },
  STRIPE_PUBLISHABLE_KEY: {
    group: "stripe",
    label: "Publishable key",
    secret: false,
    public: true,
  },

  OPENSTREETMAP_TILE_URL: {
    group: "openstreetmap",
    label: "Tile URL template",
    secret: false,
    public: true,
    placeholder: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  },
};

const GROUPS = [
  {
    key: "email",
    label: "Gmail SMTP Email Delivery",
    flag: "email_service",
    fallback: "Mock mode: emails are logged to the terminal, not sent.",
  },
  {
    key: "recaptcha",
    label: "Google reCAPTCHA",
    flag: "recaptcha",
    fallback: "Verification is skipped when the secret is missing.",
  },
  {
    key: "google_auth",
    label: "Google Sign-In (OAuth)",
    flag: "google_auth",
    fallback: "Google Sign-In is unavailable without a client ID.",
  },
  {
    key: "google_calendar",
    label: "Google Calendar",
    flag: "google_calendar",
    fallback: "Calendar sync stays in pending-credentials mode.",
  },
  {
    key: "cloudinary",
    label: "Cloudinary Cloud Storage",
    flag: "cloudinary",
    fallback: "Receipts are stored on local server disk.",
  },
  {
    key: "ocr_space",
    label: "OCR.space Receipt Scanning",
    flag: "ocr_space",
    fallback: "Tenants type the reference number manually.",
  },
  {
    key: "stripe",
    label: "Stripe Card Payments",
    flag: "stripe",
    fallback: "Card checkout runs in demo mode without live keys.",
  },
  {
    key: "openstreetmap",
    label: "OpenStreetMap Map Tiles",
    flag: "openstreetmap",
    fallback: "The landing map uses the standard OSM tile URL.",
  },
];

const MAX_LENGTH = 20000;
const CACHE_TTL_MS = 1000;

// API token formats. Each entry is checked on the server before saving and
// mirrored to the browser through GET /api/admin/env-config for instant
// feedback. Messages never include the submitted value.
const TOKEN_SPECS = {
  STRIPE_SECRET_KEY: {
    pattern: /^(sk|rk)_(test|live)_[A-Za-z0-9]{16,200}$/,
    description: "Start with sk_test_, sk_live_, rk_test_, or rk_live_, followed by 16–200 letters or numbers.",
  },
  STRIPE_PUBLISHABLE_KEY: {
    pattern: /^pk_(test|live)_[A-Za-z0-9]{16,200}$/,
    description: "Start with pk_test_ or pk_live_, followed by 16–200 letters or numbers.",
  },
  CLOUDINARY_API_KEY: {
    pattern: /^\d{8,32}$/,
    description: "Must be 8–32 digits.",
  },
  CLOUDINARY_API_SECRET: {
    pattern: /^[A-Za-z0-9_-]{16,64}$/,
    description: "Must be 16–64 letters, numbers, underscores, or hyphens.",
  },
  OCR_SPACE_API_KEY: {
    pattern: /^[A-Za-z0-9]{16,64}$/,
    description: "Must be 16–64 letters or numbers.",
  },
  RECAPTCHA_SITE_KEY: {
    pattern: /^[A-Za-z0-9_-]{20,100}$/,
    description: "Must be 20–100 letters, numbers, underscores, or hyphens.",
  },
  RECAPTCHA_SECRET: {
    pattern: /^[A-Za-z0-9_-]{20,100}$/,
    description: "Must be 20–100 letters, numbers, underscores, or hyphens.",
  },
};

let baseEnv = null;
let cachedConfig = null;
let cacheLoadedAt = 0;

function getBaseEnv() {
  if (!baseEnv) {
    baseEnv = {};
    for (const key of Object.keys(FIELDS)) {
      baseEnv[key] = process.env[key];
    }
  }
  return baseEnv;
}

function readConfig() {
  const now = Date.now();
  // shortcut: manual edits to runtimeConfig.json can take up to 1s to appear;
  // saving from Technical Settings refreshes the cache immediately.
  if (cachedConfig && now - cacheLoadedAt < CACHE_TTL_MS) {
    return { ...cachedConfig };
  }

  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
      const clean = {};
      for (const key of Object.keys(FIELDS)) {
        if (typeof parsed[key] === "string" && parsed[key].trim() !== "") {
          clean[key] = parsed[key];
        }
      }
      cachedConfig = clean;
      cacheLoadedAt = now;
      return { ...cachedConfig };
    }
  } catch (err) {
    console.error("[RUNTIME CONFIG] Could not read runtimeConfig.json:", err.message);
  }

  cachedConfig = {};
  cacheLoadedAt = now;
  return {};
}

function apply(config) {
  const base = getBaseEnv();
  for (const key of Object.keys(FIELDS)) {
    const runtimeValue = config[key];
    if (typeof runtimeValue === "string" && runtimeValue.trim() !== "") {
      process.env[key] = runtimeValue;
    } else if (base[key] !== undefined) {
      process.env[key] = base[key];
    } else {
      delete process.env[key];
    }
  }
}

function load() {
  const config = readConfig();
  apply(config);
  return config;
}

function writeConfig(config) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), "utf8");
    // Best-effort: keep secrets readable only by the server user.
    try {
      fs.chmodSync(CONFIG_FILE, 0o600);
    } catch (_) {
      // Windows does not enforce chmod.
    }
    cachedConfig = { ...config };
    cacheLoadedAt = Date.now();
  } catch (err) {
    console.error("[RUNTIME CONFIG] Could not save runtimeConfig.json:", err.message);
    throw err;
  }
}

function resetCaches() {
  try {
    require("../utils/sendEmail").resetTransporter();
  } catch (_) {
    // Email module not loaded yet.
  }
  try {
    require("../utils/googleCalendar").resetTokenCache();
  } catch (_) {
    // Google Calendar module not loaded yet.
  }
}

function validateValue(key, raw) {
  if (typeof raw !== "string") {
    throw new Error(`${key} must be a string.`);
  }

  const value = raw.trim();
  const label = FIELDS[key] ? FIELDS[key].label : key;
  const spec = TOKEN_SPECS[key];

  if (!value) {
    // An empty value means "leave unchanged" for optional fields, but a token
    // that is explicitly submitted must carry a value.
    if (spec) throw new Error(`${label} is required.`);
    return "";
  }
  if (value.length > MAX_LENGTH) {
    throw new Error(`${key} is too long.`);
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) {
    throw new Error(`${key} contains invalid control characters.`);
  }

  if (spec) {
    if (/\s/.test(value)) {
      throw new Error(`${label} must not contain spaces.`);
    }
    if (!spec.pattern.test(value)) {
      throw new Error(`${label} has an invalid format. ${spec.description}`);
    }
    return value;
  }

  switch (key) {
    case "EMAIL_USER":
    case "GOOGLE_SERVICE_ACCOUNT_EMAIL":
    case "GOOGLE_CALENDAR_ID":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        throw new Error(`${key} must be a valid email address.`);
      }
      break;
    case "GOOGLE_CLIENT_ID":
      if (!/\.apps\.googleusercontent\.com$/i.test(value)) {
        throw new Error("GOOGLE_CLIENT_ID must end with .apps.googleusercontent.com.");
      }
      break;
    case "GOOGLE_PRIVATE_KEY":
      if (!value.includes("BEGIN PRIVATE KEY")) {
        throw new Error("GOOGLE_PRIVATE_KEY must be a PEM private key.");
      }
      break;
    case "CLOUDINARY_CLOUD_NAME":
      if (!/^[a-z0-9_-]+$/i.test(value)) {
        throw new Error("CLOUDINARY_CLOUD_NAME contains invalid characters.");
      }
      break;
    case "OPENSTREETMAP_TILE_URL":
      if (!/^https:\/\//i.test(value)) {
        throw new Error("OPENSTREETMAP_TILE_URL must start with https://.");
      }
      if (!/\{z\}/.test(value) || !/\{x\}/.test(value) || !/\{y\}/.test(value)) {
        throw new Error("OPENSTREETMAP_TILE_URL must contain {z}, {x}, and {y}.");
      }
      break;
    default:
      break;
  }

  return value;
}

function save({ updates = {}, clear = [] } = {}) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    throw new Error("updates must be an object.");
  }
  if (!Array.isArray(clear)) {
    throw new Error("clear must be an array of keys.");
  }

  const current = readConfig();
  const next = { ...current };
  const changed = [];

  for (const [key, raw] of Object.entries(updates)) {
    if (!(key in FIELDS)) {
      throw new Error(`Unknown configuration key: ${key}`);
    }
    const value = validateValue(key, raw);
    if (value) {
      next[key] = value;
      changed.push(key);
    }
  }

  for (const key of clear) {
    if (!(key in FIELDS)) {
      throw new Error(`Unknown configuration key: ${key}`);
    }
    delete next[key];
    changed.push(key);
  }

  if (!changed.length) {
    throw new Error("No changes to save.");
  }

  writeConfig(next);
  apply(next);
  resetCaches();

  return {
    changed,
    status: getStatus(),
  };
}

function mask(value) {
  if (!value) return "";
  const text = String(value);
  if (text.length <= 8) return "••••••••";
  return `••••${text.slice(-4)}`;
}

function getStatus() {
  const config = readConfig();
  const base = getBaseEnv();

  const groups = GROUPS.map((group) => {
    const keys = Object.keys(FIELDS).filter((key) => FIELDS[key].group === group.key);

    const fields = keys.map((key) => {
      const meta = FIELDS[key];
      const runtimeValue = config[key] || "";
      const baseValue = base[key] || "";
      const value = runtimeValue || baseValue;

      return {
        key,
        label: meta.label,
        secret: Boolean(meta.secret),
        multiline: Boolean(meta.multiline),
        placeholder: meta.placeholder || "",
        hint: meta.hint || "",
        source: runtimeValue ? "runtime" : baseValue ? "env" : "none",
        configured: Boolean(value && String(value).trim()),
        value: meta.secret ? "" : value,
        preview: meta.secret ? (meta.multiline ? (value ? "•••• saved" : "") : mask(value)) : "",
        tokenSpec: TOKEN_SPECS[key]
          ? { description: TOKEN_SPECS[key].description, pattern: TOKEN_SPECS[key].pattern.source }
          : null,
        required: Boolean(TOKEN_SPECS[key]),
      };
    });

    return {
      key: group.key,
      label: group.label,
      flag: group.flag,
      fallback: group.fallback,
      configured: fields.every((field) => field.configured),
      fields,
    };
  });

  return { groups };
}

function getPublicConfig() {
  return {
    recaptchaSiteKey: process.env.RECAPTCHA_SITE_KEY || "",
    openstreetmapTileUrl: process.env.OPENSTREETMAP_TILE_URL || "",
  };
}

module.exports = {
  load,
  save,
  getStatus,
  getPublicConfig,
  validateValue,
  FIELDS,
  GROUPS,
};
