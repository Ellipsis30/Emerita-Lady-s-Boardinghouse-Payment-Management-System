// server/middleware/authRateLimiter.js
// Limits how many auth attempts (login, password reset, etc.) one IP can make
// in a given time window, to slow down brute-force / bot attacks.

const rateLimit = require("express-rate-limit");

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // allow 10 requests per IP per window
  standardHeaders: true, // return rate limit info in RateLimit-* headers
  legacyHeaders: false,
  message: {
    message: "Too many attempts. Please try again later.",
  },
});

module.exports = authRateLimiter;