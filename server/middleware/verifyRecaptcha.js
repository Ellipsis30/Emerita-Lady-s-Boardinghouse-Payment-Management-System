const axios = require("axios");
const { isEnabled } = require("../config/featureFlags");

// Middleware: verifies a Google reCAPTCHA token before allowing the request through
// Supports:
// 1. Technical Kill Switch: when recaptcha is turned OFF in technical settings.
// 2. Empty RECAPTCHA_SECRET: when RECAPTCHA_SECRET="" in .env (mock/developer mode).
async function verifyRecaptcha(req, res, next) {
  try {
    const isKillSwitchActive = !isEnabled("recaptcha");
    const isSecretEmpty = !process.env.RECAPTCHA_SECRET || process.env.RECAPTCHA_SECRET.trim() === "";

    // ── External API Kill Switch or Empty Secret in .env ──────────────────────
    if (isKillSwitchActive || isSecretEmpty) {
      const reason = isKillSwitchActive
        ? "[KILL SWITCH ACTIVE] Google reCAPTCHA External API is DISABLED"
        : "[MOCK MODE] RECAPTCHA_SECRET is empty in .env";
      console.log(`${reason}. Bypassing verification.`);
      return next();
    }

    const { recaptchaToken } = req.body;

    if (!recaptchaToken || typeof recaptchaToken !== "string" || recaptchaToken.trim() === "") {
      return res.status(400).json({ message: "reCAPTCHA verification is required. Please check the 'I'm not a robot' box." });
    }

    // Proceed with verification against Google's siteverify endpoint
    const secret = process.env.RECAPTCHA_SECRET;

    const response = await axios.post(
      "https://www.google.com/recaptcha/api/siteverify",
      null,
      {
        params: {
          secret: secret,
          response: recaptchaToken.trim(),
        },
        timeout: 10000,
      }
    );

    const { success } = response.data || {};

    if (!success) {
      return res.status(403).json({ message: "reCAPTCHA verification failed. Please try again." });
    }

    // Passed — continue to the actual login route
    next();
  } catch (err) {
    console.error("[RECAPTCHA ERROR]", err);
    return res.status(500).json({ message: "Server error during reCAPTCHA verification." });
  }
}

module.exports = verifyRecaptcha;
