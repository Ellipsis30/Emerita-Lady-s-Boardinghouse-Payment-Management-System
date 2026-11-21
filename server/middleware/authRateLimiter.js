// server/middleware/authRateLimiter.js
// Limits how many auth attempts (login, password reset, etc.) one IP can make
// in a given time window, to slow down brute-force / bot attacks.

const rateLimit = require("express-rate-limit");

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.AUTH_RATE_LIMIT_MAX ? parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) : 20, // I change rani for testing like at least 50
  standardHeaders: true, // return rate limit info in RateLimit-* headers
  legacyHeaders: false,
  message: {
    message: "Too many attempts. Please try again later.",
  },
});

module.exports = authRateLimiter;