// ============================================================
// server/utils/developerApproval.js
// ── DEVELOPER APPROVAL GATE FOR EXTERNAL APIs ───────────────
//
// External API switches may only be turned OFF (and their
// credentials edited) while the developer has unlocked them.
// One approval unlocks every external API for 30 minutes.
//
// State lives on disk so it survives restarts and cannot be
// faked from the browser.
// ============================================================

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const STATE_FILE = path.join(DATA_DIR, "developerApproval.json");

const UNLOCK_MS = 30 * 60 * 1000; // how long one approval lasts
const PENDING_MS = 10 * 60 * 1000; // how long the emailed link stays valid
const REQUEST_COOLDOWN_MS = 60 * 1000; // one request per minute

function readState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch (err) {
    console.error("[DEVELOPER APPROVAL] Could not read state:", err.message);
  }
  return {};
}

function writeState(state) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf8");
}

function parseTime(value) {
  const ms = Date.parse(value || "");
  return Number.isFinite(ms) ? ms : null;
}

function isUnlocked() {
  const until = parseTime(readState().unlockedUntil);
  return until !== null && until > Date.now();
}

function getStatus() {
  const state = readState();
  const now = Date.now();
  const until = parseTime(state.unlockedUntil);
  const pendingUntil = parseTime(state.pending && state.pending.expiresAt);
  const lastRequest = parseTime(state.lastRequestAt);

  const unlocked = until !== null && until > now;
  const pending = pendingUntil !== null && pendingUntil > now;
  const retryMs = lastRequest === null ? 0 : Math.max(0, REQUEST_COOLDOWN_MS - (now - lastRequest));

  return {
    unlocked,
    unlockedUntil: unlocked ? new Date(until).toISOString() : null,
    pending,
    pendingExpiresAt: pending ? new Date(pendingUntil).toISOString() : null,
    retryAfterSeconds: Math.ceil(retryMs / 1000),
  };
}

function fail(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Creates a one-time approval token. The token is only ever sent to the developer.
function requestApproval({ requestedBy }) {
  const state = readState();
  const now = Date.now();
  const lastRequest = parseTime(state.lastRequestAt);

  if (lastRequest !== null && now - lastRequest < REQUEST_COOLDOWN_MS) {
    const err = fail(
      `Please wait ${Math.ceil((REQUEST_COOLDOWN_MS - (now - lastRequest)) / 1000)}s before requesting approval again.`,
      429
    );
    throw err;
  }

  const token = crypto.randomBytes(24).toString("hex");
  const requestedAt = new Date(now).toISOString();

  writeState({
    ...state,
    pending: {
      token,
      expiresAt: new Date(now + PENDING_MS).toISOString(),
      requestedBy: String(requestedBy || ""),
      requestedAt,
    },
    lastRequestAt: requestedAt,
  });

  return { token, expiresAt: new Date(now + PENDING_MS).toISOString() };
}

// Single-use: the pending token is cleared the moment it is accepted.
function approve(token) {
  const state = readState();
  const pending = state.pending;

  if (!pending || !token || pending.token !== token) {
    throw fail("This approval link is invalid or was already used.", 400);
  }
  if (parseTime(pending.expiresAt) < Date.now()) {
    throw fail("This approval link expired. Request a new one from Technical Settings.", 410);
  }

  const unlockedUntil = new Date(Date.now() + UNLOCK_MS).toISOString();
  writeState({ unlockedUntil, lastRequestAt: state.lastRequestAt || null, pending: null });

  return { unlockedUntil, requestedBy: pending.requestedBy };
}

function lock() {
  const state = readState();
  writeState({ ...state, unlockedUntil: null, pending: null });
}

module.exports = {
  isUnlocked,
  getStatus,
  requestApproval,
  approve,
  lock,
  UNLOCK_MS,
  PENDING_MS,
};
