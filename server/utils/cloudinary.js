const axios = require("axios");
const FormData = require("form-data");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { isEnabled } = require("../config/featureFlags");

// ─────────────────────────────────────────────────────────────────────────────
// Cloudinary Cloud Storage Utility
// Uploads receipt images to Cloudinary using their Upload API (unsigned or signed).
// Falls back gracefully when credentials are not configured.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true when all three Cloudinary env variables are set.
 */
function isConfigured() {
  const has = (value) => Boolean(value && value.trim() !== "");
  return (
    has(process.env.CLOUDINARY_CLOUD_NAME) &&
    has(process.env.CLOUDINARY_API_KEY) &&
    has(process.env.CLOUDINARY_API_SECRET)
  );
}

/**
 * Generates a Cloudinary signed upload signature.
 * Required for authenticated (non-preset) uploads.
 */
function generateSignature(params, apiSecret) {
  const sortedKeys = Object.keys(params).sort();
  const signString = sortedKeys.map((k) => `${k}=${params[k]}`).join("&");
  return crypto.createHash("sha1").update(signString + apiSecret).digest("hex");
}

/**
 * Uploads a file buffer or local file path to Cloudinary.
 *
 * @param {Object} options
 * @param {Buffer|null}  options.buffer    - File buffer (preferred)
 * @param {string|null}  options.filePath  - Local disk path (fallback)
 * @param {string}       options.fileName  - Original file name (used for format detection)
 * @param {string}       [options.folder]  - Cloudinary folder path
 * @returns {Promise<{ url: string, publicId: string }>}
 */
async function uploadReceipt({ buffer, filePath, fileName, folder = "emerita/receipts" }) {
  if (!isEnabled("cloudinary")) {
    throw new Error("Cloudinary is disabled by the administrator via technical settings.");
  }

  if (!isConfigured()) {
    throw new Error(
      "Cloudinary is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to server/.env."
    );
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();
  const timestamp = Math.floor(Date.now() / 1000);

  const signatureParams = {
    folder,
    timestamp,
  };

  const signature = generateSignature(signatureParams, apiSecret);

  const form = new FormData();

  if (buffer) {
    // Determine extension from filename
    const ext = path.extname(fileName || "").slice(1) || "jpg";
    form.append("file", buffer, { filename: `receipt.${ext}`, contentType: guessMime(ext) });
  } else if (filePath) {
    form.append("file", fs.createReadStream(filePath));
  } else {
    throw new Error("Either buffer or filePath must be provided to uploadReceipt.");
  }

  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;

  const response = await axios.post(uploadUrl, form, {
    headers: form.getHeaders(),
    timeout: 30000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  });

  return {
    url: response.data.secure_url,
    publicId: response.data.public_id,
  };
}

function guessMime(ext) {
  const map = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", pdf: "application/pdf" };
  return map[ext.toLowerCase()] || "application/octet-stream";
}

module.exports = { isConfigured, uploadReceipt };

