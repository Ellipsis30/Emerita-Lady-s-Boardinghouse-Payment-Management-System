const axios = require("axios");

// Middleware: verifies a Google reCAPTCHA token before allowing the request through
async function verifyRecaptcha(req, res, next) {
  try {
    const { recaptchaToken } = req.body;

    if (!recaptchaToken) {
      return res.status(400).json({ message: "reCAPTCHA verification is required." });
    }

    // Proceed with verification

    const secret = process.env.RECAPTCHA_SECRET;

    const response = await axios.post(
      "https://www.google.com/recaptcha/api/siteverify",
      null,
      {
        params: {
          secret: secret,
          response: recaptchaToken,
        },
      }
    );

    const { success } = response.data;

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