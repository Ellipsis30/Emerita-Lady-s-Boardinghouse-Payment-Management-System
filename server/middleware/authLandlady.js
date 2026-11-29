
// server/middleware/authLandlady.js
// Protects routes that only the logged-in landlady/admin should access.
// Checks for a valid JWT, rejects revoked tokens, loads the account from
// MongoDB (so deactivation and permission edits apply immediately), and
// enforces the permission area that the request belongs to.

const jwt = require("jsonwebtoken");
const Landlady = require("../models/Landlady");
const RevokedToken = require("../models/RevokedToken");
const { KEYS, areaForPath, canAccess } = require("../config/adminPermissions");

function redirectToAdminPage(req, res) {
  const acceptsHtml = req.accepts && req.accepts("html");
  const isDirectNav =
    !req.xhr &&
    (!req.headers["x-requested-with"] ||
      req.headers["sec-fetch-dest"] === "document");

  if (!acceptsHtml || !isDirectNav) return false;

  if (req.baseUrl.includes("/transactions") || req.path.includes("/transactions")) {
    return res.redirect("/admin/transactions");
  }
  if (req.baseUrl.includes("/reports") || req.path.includes("/reports")) {
    return res.redirect("/admin/reports");
  }
  if (req.baseUrl.includes("/audit-log") || req.path.includes("/audit-log")) {
    return res.redirect("/admin/audit-log");
  }

  return res.redirect("/admin/dashboard");
}

async function authLandlady(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization || req.headers.Authorization;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (req.query && req.query.token) {
      token = req.query.token;
    }

    if (!token) {
      if (redirectToAdminPage(req, res)) return;
      return res.status(401).json({
        message: "No token provided. Please log in.",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({
          message: "Session expired. Please log in again.",
        });
      }

      return res.status(401).json({
        message: "Invalid token. Please log in again.",
      });
    }

    // Reject tokens that were revoked during logout.
    const isRevoked = await RevokedToken.findOne({ token });

    if (isRevoked) {
      return res.status(401).json({
        message: "Token has been revoked. Please log in again.",
      });
    }

    // Make sure this token actually belongs to an admin, not a tenant.
    if (decoded.role !== "landlady") {
      return res.status(403).json({
        message: "Access denied. Landlady account required.",
      });
    }

    const landlady = await Landlady.findById(decoded.id)
      .select("fullName email role permissions accountStatus")
      .lean();

    if (!landlady) {
      return res.status(401).json({
        message: "Account not found. Please log in again.",
      });
    }

    if (landlady.accountStatus !== "active") {
      return res.status(403).json({
        message: "This admin account is inactive. Ask the owner to restore it.",
      });
    }

    const role = landlady.role || "owner";

    req.landlady = {
      id: String(landlady._id),
      role,
      permissions: role === "owner" ? [...KEYS] : landlady.permissions || [],
      fullName: landlady.fullName,
      email: landlady.email,
    };

    const area = areaForPath(req.originalUrl);

    if (area === null) {
      // Fail closed: every admin API path must map to an area.
      console.warn("[AUTH] No permission area mapped for", req.method, req.originalUrl);

      return res.status(403).json({
        message: "This section is not available.",
      });
    }

    if (!canAccess(req.landlady, area)) {
      return res.status(403).json({
        message: "You do not have access to this section.",
      });
    }

    return next();
  } catch (err) {
    console.error("[AUTH LANDLADY ERROR]", err);

    return res.status(500).json({
      message: "Server error during authentication.",
    });
  }
}

module.exports = authLandlady;
