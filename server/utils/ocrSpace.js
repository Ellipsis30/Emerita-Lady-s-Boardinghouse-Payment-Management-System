const axios = require("axios");
const fs = require("fs");
const path = require("path");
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
 * Detects Philippine mobile and landline phone numbers:
 * - 09XXXXXXXXX (11 digits)
 * - 9XXXXXXXXX (10 digits)
 * - 639XXXXXXXXX or +639XXXXXXXXX (12 digits)
 * - 0639XXXXXXXXX (13 digits with leading zero)
 * - Landlines with area code: (02) XXXX XXXX or 02XXXXXXXX
 */
function isPhoneNumber(str) {
  if (!str) return false;
  const digits = str.replace(/\D/g, "");
  // 11 digits starting with 09
  if (/^09\d{9}$/.test(digits)) return true;
  // 10 digits starting with 9 (e.g. 9171234567)
  if (/^9\d{9}$/.test(digits)) return true;
  // 12 digits starting with 639
  if (/^639\d{9}$/.test(digits)) return true;
  // 13 digits starting with 0639
  if (/^0639\d{9}$/.test(digits)) return true;
  // Landline 8-10 digits starting with 02, 03, 04, 05, 07, 08
  if (/^0[2-8]\d{7,8}$/.test(digits)) return true;
  return false;
}

/**
 * Parses raw OCR text to extract reference number and amount.
 * Handles Philippine e-wallets (GCash, Maya, ShopeePay, GrabPay) and bank apps (BPI, BDO, UnionBank, GoTyme, etc.)
 *
 * @param {string} text - Raw text from OCR engine
 * @returns {{ referenceNumber: string|null, amount: number|null }}
 */
function parseReceiptText(text) {
  if (!text || typeof text !== "string") {
    return { referenceNumber: null, amount: null };
  }

  // Pre-scrub sender/recipient mobile phone numbers so they never get captured
  const scrubbedText = text
    .replace(/(?:sent\s+to|transferred\s+to|transfer\s+to|paid\s+to|mobile|phone|contact|user|account|recipient|sender)\s*(?:no|num(?:ber)?)?\.?\s*[:.-]?\s*(?:\+?63|0)?9\d{2}[\s.-]?\d{3,4}[\s.-]?\d{4}/gi, " ")
    .replace(/(?:\+?63|0)?9\d{2}[\s.-]\d{3,4}[\s.-]\d{4}\b/g, " ")
    .replace(/\b(?:\+?63|0)?9\d{9}\b/g, " ");

  // Normalize spaces and linebreaks while keeping singleLine for cross-line label matching
  const normalized = scrubbedText.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  const singleLine = normalized.replace(/\n+/g, " ");

  let referenceNumber = null;

  // Comprehensive label prefix:
  // Matches: Ref, Reference, Claim Ref, Claim Reference, Trans, Transaction, Txn,
  // Confirmation, InstaPay Ref, InstaPay Trace, Trace, RRN, Sequence, Seq, Approval, Receipt, Order
  // Followed by optional: No, ID, 1D, lD, Number, Num, #, Code, Ref, etc.
  // Also skips in-between OCR artifacts like 'Copy', 'Tap to copy', '[ ]', etc.
  const labelPrefix = /(?:^|\b)(?:(?:claim\s+)?ref(?:erence)?(?:\.|\b)|trans(?:action)?|txn|confirmation|instapay(?:\s*(?:ref|trace|no))?|trace|rrn|sequence|seq|approval|receipt)\s*(?:id|1d|ld|no|#|code|num(?:ber)?|ref)?\.?(?:\s*(?:copy|tap\s+to\s+copy|\[.*?\]|[口ど]))?[\s.:#-]+/i;

  const regexGlobal = new RegExp(labelPrefix.source, "gi");
  let match;
  while ((match = regexGlobal.exec(singleLine)) !== null) {
    const afterLabel = singleLine.substring(match.index + match[0].length).trim();

    // 1. UUID (36 chars: 8-4-4-4-12 hex string, common in Maya)
    const uuidM = afterLabel.match(/^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/i);
    if (uuidM) {
      referenceNumber = uuidM[1];
      break;
    }

    // 2. Hyphenated alphanumeric or numeric (e.g. PAY-20261020-2F9E14, 9A3B-4C5D-6E7F, 1234-5678-9012, TRX-12345)
    const hyphenM = afterLabel.match(/^([A-Za-z0-9]{2,8}(?:-[A-Za-z0-9]{2,8}){1,5})/i);
    if (hyphenM) {
      const cand = hyphenM[1];
      const digitsOnly = cand.replace(/\D/g, "");
      if (!isPhoneNumber(digitsOnly)) {
        referenceNumber = cand;
        break;
      }
    }

    // 3. Spaced numeric chunks (e.g. GCash/Maya 0021 547 896321, 1002 9384 8192) - matched before spaced alpha to avoid eating words
    const spacedNumM = afterLabel.match(/^(\d{3,6}(?:\s+\d{3,6}){1,3})(?=\s+[A-Za-z]|\s*$|\s*[:.-])/);
    if (spacedNumM) {
      const cand = spacedNumM[1].replace(/\s+/g, "");
      if (cand.length >= 6 && !isPhoneNumber(cand)) {
        referenceNumber = cand;
        break;
      }
    }

    // 4. Spaced alphanumeric chunks (e.g. 9A3B 4C5D 6E7F)
    const spacedAlphaM = afterLabel.match(/^([A-Za-z0-9]{3,6}(?:\s+[A-Za-z0-9]{3,6}){1,3})(?=\s+(?:amount|total|paid|date|status|php|₱)|\s*$)/i);
    if (spacedAlphaM) {
      const cand = spacedAlphaM[1].replace(/\s+/g, "");
      if (cand.length >= 6 && /[A-Za-z]/.test(cand) && /[0-9]/.test(cand) && !isPhoneNumber(cand)) {
        referenceNumber = cand;
        break;
      }
    }

    // 5. Continuous single token (alphanumeric or numeric, 6-36 chars)
    // Handles Maya alphanumeric (e.g. c37a98b21ef4, CA1234567890AB), Maya 12/16-digit refs, InstaPay 6-digit trace (e.g. 892145)
    const tokenM = afterLabel.match(/^([A-Za-z0-9-]{6,36})/);
    if (tokenM) {
      const cand = tokenM[1].trim();
      if (!isPhoneNumber(cand) && !/^(amount|details|payment|success|emerita|boardinghouse|express|receipt|status|pending|successful)$/i.test(cand)) {
        referenceNumber = cand;
        break;
      }
    }
  }

  // ── Fallbacks: Unlabeled Standalone Patterns ──────────────────────────────
  if (!referenceNumber) {
    // Standalone UUID (Maya)
    const uuidStandalone = singleLine.match(/\b([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\b/i);
    if (uuidStandalone) referenceNumber = uuidStandalone[1];
  }

  if (!referenceNumber) {
    // Standalone structured codes (PAY-..., CA...)
    const payM = singleLine.match(/\b(PAY-\d{8}-[A-Za-z0-9]{6})\b/i);
    if (payM) referenceNumber = payM[1];
  }

  if (!referenceNumber) {
    const caM = singleLine.match(/\b(CA\d{10,14}[A-Za-z0-9]?)\b/i);
    if (caM) referenceNumber = caM[1];
  }

  if (!referenceNumber) {
    // Standalone GCash 13-digit sequence
    const gcashM = singleLine.match(/\b(\d{4}\s+\d{3}\s+\d{6})\b/) || singleLine.match(/\b(\d{4}\s+\d{4}\s+\d{5})\b/) || singleLine.match(/\b(\d{13})\b/);
    if (gcashM) {
      const cand = gcashM[1].replace(/\s+/g, "");
      if (!isPhoneNumber(cand)) referenceNumber = cand;
    }
  }

  // 3. Amount parsing
  let amount = null;
  const amountPatterns = [
    // Symbol / currency prefix: ₱ or PHP or Php or P followed by number
    /(?:₱|PHP|Php)\s*([\d,]+(?:\.\d{1,2})?)/i,
    // Labeled amount: "Amount: 1,800.00" or "Total: 1800" or "Paid: 1,800.00"
    /(?:amount\s*(?:paid|sent)?|total\s*(?:amount)?|paid|sent)\s*[:.\s-]*(?:php|₱|p)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    // Standalone P followed by space and numbers with decimals (e.g. P 1,800.00)
    /\bP\s*([\d,]+\.\d{2})\b/i,
  ];

  for (const pattern of amountPatterns) {
    const match = singleLine.match(pattern);
    if (match) {
      const raw = match[1].replace(/,/g, "");
      const parsed = parseFloat(raw);
      if (!isNaN(parsed) && parsed > 0 && parsed <= 500000) {
        amount = parsed;
        break;
      }
    }
  }

  return { referenceNumber, amount };
}

const ALLOWED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".bmp", ".gif", ".tif", ".tiff", ".webp"];

/**
 * Returns an allowed file extension for OCR.space (.jpg, .png, .pdf, etc.)
 */
function ensureValidExtension(fileName, mimeType) {
  const ext = path.extname(fileName || "").toLowerCase();
  if (ALLOWED_EXTENSIONS.includes(ext)) {
    return ext;
  }
  if (mimeType) {
    const m = mimeType.toLowerCase();
    if (m === "image/png") return ".png";
    if (m === "application/pdf") return ".pdf";
    if (m === "image/webp") return ".webp";
    if (m === "image/gif") return ".gif";
    if (m === "image/bmp") return ".bmp";
  }
  return ".jpg";
}

/**
 * Ensures the filename sent in multipart/form-data has a recognized extension that OCR.space accepts.
 */
function normalizeOcrFilename(fileName, mimeType) {
  const ext = ensureValidExtension(fileName, mimeType);
  const base = path.basename(fileName || "receipt", path.extname(fileName || "")).replace(/[^\w-]/g, "_") || "receipt";
  return `${base}${ext}`;
}

/**
 * Ensures URLs passed to OCR.space end in an allowed extension.
 * When Cloudinary generates extensionless URLs, appending the extension (e.g. .jpg)
 * allows Cloudinary to deliver the correct asset format and passes OCR.space URL validation.
 */
function normalizeOcrImageUrl(url, mimeType) {
  if (!url) return url;
  const cleanUrl = url.split("?")[0];
  const ext = path.extname(cleanUrl).toLowerCase();
  if (ALLOWED_EXTENSIONS.includes(ext)) {
    return url;
  }
  const fallbackExt = ensureValidExtension("", mimeType);
  return `${url}${fallbackExt}`;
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
 * @param {string|null} options.mimeType  - MIME type of the file
 * @returns {Promise<{ rawText: string, referenceNumber: string|null, amount: number|null }>}
 */
async function scanReceipt({ imageUrl = null, filePath = null, buffer = null, fileName = null, mimeType = null }) {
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
    const safeUrl = normalizeOcrImageUrl(imageUrl, mimeType);
    // Use URL-based scanning (fastest — no file transfer needed when Cloudinary URL is available)
    response = await axios.post(
      ocrEndpoint,
      new URLSearchParams({
        url: safeUrl,
        apikey: apiKey,
        language: "eng",
        isOverlayRequired: "false",
        detectOrientation: "true",
        scale: "true",
        isTable: "false",
        OCREngine: "2",
      }).toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeout: 25000,
      }
    );
  } else if (buffer || filePath) {
    // Use file upload scanning from buffer (in-memory) or disk stream
    const safeName = normalizeOcrFilename(fileName || (filePath ? path.basename(filePath) : "receipt.jpg"), mimeType);
    const form = new FormData();
    if (buffer) {
      form.append("file", buffer, { filename: safeName });
    } else {
      form.append("file", fs.createReadStream(filePath), { filename: safeName });
    }
    form.append("apikey", apiKey);
    form.append("language", "eng");
    form.append("isOverlayRequired", "false");
    form.append("detectOrientation", "true");
    form.append("scale", "true");
    form.append("isTable", "false");
    form.append("OCREngine", "2");

    response = await axios.post(ocrEndpoint, form, {
      headers: form.getHeaders(),
      timeout: 25000,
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

module.exports = { isConfigured, scanReceipt, parseReceiptText, isPhoneNumber };

