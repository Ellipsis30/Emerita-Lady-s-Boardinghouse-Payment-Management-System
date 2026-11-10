const axios = require("axios");
const fs = require("fs");
const FormData = require("form-data");
const { isEnabled } = require("../config/featureFlags");

// ─────────────────────────────────────────────────────────────────────────────
// OCR.space Data Extraction Utility
// Scans payment receipt images and extracts reference numbers and amounts.
// Free tier: 500 scans/day — no subscription needed.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true when the OCR_SPACE_API_KEY is configured in .env.
 */
function isConfigured() {
  return Boolean(process.env.OCR_SPACE_API_KEY && process.env.OCR_SPACE_API_KEY.trim() !== "");
}

/**
 * Philippine GCash/Maya reference number patterns:
 * - GCash: typically 13 digits
 * - Maya: 10–13 digits
 * - Generic bank ref: mixed alphanumeric with possible dashes
 */
const REF_PATTERNS = [
  /(?:ref(?:erence)?[\s\S]{0,30}?no\.?|ref(?:erence)?[\s\S]{0,10}?:)\s*([\w\-]{8,20})/i,
  /(?:transaction\s*(?:no|id|#)\.?)\s*[:.\s]*([\w\-]{8,20})/i,
  /(?:confirmation\s*(?:no|id|#)\.?)\s*[:.\s]*([\w\-]{8,20})/i,
  /\b(\d{13})\b/,                     // GCash 13-digit ref
  /\b([A-Z0-9]{10,16})\b/,            // Uppercase alphanumeric code
];

/**
 * Amount patterns — looks for Philippine Peso amounts.
 */
const AMOUNT_PATTERNS = [
  /₱\s*([\d,]+(?:\.\d{1,2})?)/,
  /PHP\s*([\d,]+(?:\.\d{1,2})?)/i,
  /(?:amount|total|paid|sent)\s*[:.\s]*(?:php|₱)?\s*([\d,]+(?:\.\d{1,2})?)/i,
];

/**
 * Parses raw OCR text to extract reference number and amount.
 *
 * @param {string} text - Raw text from OCR engine
 * @returns {{ referenceNumber: string|null, amount: number|null }}
 */
function parseReceiptText(text) {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\s+/g, " ").trim();

  let referenceNumber = null;
  for (const pattern of REF_PATTERNS) {
    const match = normalized.match(pattern);
    if (match) {
      referenceNumber = match[1].trim().replace(/\s/g, "");
      break;
    }
  }

  let amount = null;
  for (const pattern of AMOUNT_PATTERNS) {
    const match = normalized.match(pattern);
    if (match) {
      const raw = match[1].replace(/,/g, "");
      const parsed = parseFloat(raw);
      if (!isNaN(parsed) && parsed > 0) {
        amount = parsed;
        break;
      }
    }
  }

  return { referenceNumber, amount };
}

/**
 * Scans a receipt image via OCR.space API.
 * Accepts either a Cloudinary URL or a local file path.
 *
 * @param {Object} options
 * @param {string|null} options.imageUrl  - Public HTTPS URL of the image (preferred when Cloudinary is active)
 * @param {string|null} options.filePath  - Local disk path (fallback when Cloudinary not configured)
 * @param {Buffer|null} options.buffer    - Memory buffer (for in-memory preview scanning)
 * @param {string|null} options.fileName  - Original file name
 * @returns {Promise<{ rawText: string, referenceNumber: string|null, amount: number|null }>}
 */
async function scanReceipt({ imageUrl = null, filePath = null, buffer = null, fileName = null }) {
  if (!isEnabled("ocr_space")) {
    throw new Error("OCR.space is disabled by the administrator via technical settings.");
  }

  if (!isConfigured()) {
    throw new Error(
      "OCR.space is not configured. Add OCR_SPACE_API_KEY to server/.env. Get a free key at https://ocr.space/ocrapi"
    );
  }

  const apiKey = process.env.OCR_SPACE_API_KEY.trim();
  const ocrEndpoint = "https://api.ocr.space/parse/image";

  let response;

  if (imageUrl) {
    // Use URL-based scanning (fastest — no file transfer needed when Cloudinary URL is available)
    response = await axios.post(
      ocrEndpoint,
      new URLSearchParams({
        url: imageUrl,
        apikey: apiKey,
        language: "eng",
        isOverlayRequired: "false",
        detectOrientation: "true",
        scale: "true",
        isTable: "false",
      }).toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeout: 15000,
      }
    );
  } else if (buffer || filePath) {
    // Use file upload scanning from buffer (in-memory) or disk stream
    const form = new FormData();
    if (buffer) {
      form.append("file", buffer, { filename: fileName || "receipt.jpg" });
    } else {
      form.append("file", fs.createReadStream(filePath));
    }
    form.append("apikey", apiKey);
    form.append("language", "eng");
    form.append("isOverlayRequired", "false");
    form.append("detectOrientation", "true");
    form.append("scale", "true");

    response = await axios.post(ocrEndpoint, form, {
      headers: form.getHeaders(),
      timeout: 20000,
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });
  } else {
    throw new Error("Either imageUrl, buffer, or filePath must be provided to scanReceipt.");
  }

  const result = response.data;

  if (!result || result.IsErroredOnProcessing) {
    const errMsg = result?.ErrorMessage?.[0] || "OCR processing failed.";
    throw new Error(`[OCR.space] ${errMsg}`);
  }

  const rawText = (result.ParsedResults || [])
    .map((r) => r.ParsedText || "")
    .join("\n")
    .trim();

  const { referenceNumber, amount } = parseReceiptText(rawText);

  return { rawText, referenceNumber, amount };
}

module.exports = { isConfigured, scanReceipt };

