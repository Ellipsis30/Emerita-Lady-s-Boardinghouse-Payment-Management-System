// server/middleware/authLandlady.js
// Protects routes that only the logged-in landlady should access.
// Checks for a valid JWT in the Authorization header or query parameter,
// confirms it belongs to a landlady (not a tenant token), and attaches her id to req.landlady.

const jwt = require("jsonwebtoken");

function authLandlady(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization || req.headers.Authorization;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (req.query && req.query.token) {
      token = req.query.token;
    }

    if (!token) {
      // If a browser is directly opening this page in address bar, redirect to the corresponding UI screen
      const acceptsHtml = req.accepts && req.accepts("html");
      const isDirectNav = !req.xhr && (!req.headers["x-requested-with"] || req.headers["sec-fetch-dest"] === "document");

      if (acceptsHtml && isDirectNav) {
        if (req.baseUrl.includes("/transactions") || req.path.includes("/transactions")) {
          return res.redirect("/admin/transactions.html");
        }
        if (req.baseUrl.includes("/reports") || req.path.includes("/reports")) {
          return res.redirect("/admin/reports.html");
        }
        if (req.baseUrl.includes("/audit-log") || req.path.includes("/audit-log")) {
          return res.redirect("/admin/audit-log.html");
        }
        return res.redirect("/admin/dashboard.html");
      }

      return res.status(401).json({ message: "No token provided. Please log in." });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({ message: "Session expired. Please log in again." });
      }
      return res.status(401).json({ message: "Invalid token. Please log in again." });
    }

    // Make sure this token actually belongs to a landlady, not a tenant
    if (decoded.role !== "landlady") {
      return res.status(403).json({ message: "Access denied. Landlady account required." });
    }

    // Attach decoded info so the next route handler can use it
    req.landlady = { id: decoded.id };

    next();
  } catch (err) {
    console.error("[AUTH LANDLADY ERROR]", err);
    return res.status(500).json({ message: "Server error during authentication." });
  }
}

module.exports = authLandlady;
