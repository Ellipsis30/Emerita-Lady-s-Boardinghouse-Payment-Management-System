const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const Landlady = require("../models/Landlady");
const LandladyLoginAttempt = require("../models/LandladyLoginAttempt");
const RevokedToken = require("../models/RevokedToken");
const logActivity = require("../utils/logActivity");

// Every login attempt is recorded, including failures. Never let an audit
// write failure block the login itself.
function recordAttempt(req, { landladyId = null, identifierUsed, isSuccessful, failureReason = null }) {
  return LandladyLoginAttempt.create({
    landladyId,
    identifierUsed,
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    recaptchaPassed: true, // controller only runs after verifyRecaptcha passes
    isSuccessful,
    failureReason,
  }).catch((err) => console.error("[LANDLADY LOGIN ATTEMPT WRITE ERROR]", err));
}

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const landlady = await Landlady.findOne({ email: email.toLowerCase().trim() });
    if (!landlady) {
      await recordAttempt(req, {
        identifierUsed: email,
        isSuccessful: false,
        failureReason: "Unknown email",
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(password, landlady.passwordHash);
    if (!isMatch) {
      await recordAttempt(req, {
        landladyId: landlady._id,
        identifierUsed: email,
        isSuccessful: false,
        failureReason: "Invalid password",
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }

    if (landlady.accountStatus !== "active") {
      await recordAttempt(req, {
        landladyId: landlady._id,
        identifierUsed: email,
        isSuccessful: false,
        failureReason: "Account inactive",
      });
      return res.status(403).json({
        message: "This admin account is inactive. Ask the owner to restore it.",
      });
    }

    const token = jwt.sign(
      { id: landlady._id, role: "landlady" },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );
    landlady.lastLoginAt = new Date();
    await landlady.save();

    await recordAttempt(req, {
      landladyId: landlady._id,
      identifierUsed: email,
      isSuccessful: true,
    });

    logActivity(req, {
      actor:       { type: "landlady", id: landlady._id },
      action:      "landlady_login",
      description: `${landlady.fullName} signed in to the admin portal.`,
      target:      landlady.email,
    }).catch(() => {});

    res.status(200).json({
      message: "Login successful.",
      token,
      landlady: { id: landlady._id, name: landlady.fullName, email: landlady.email },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error during login." });
  }
};

exports.logout = async (req, res) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "No token provided. Please log in." });
    }

    const token = authHeader.split(" ")[1];

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({ message: "Session expired. Please log in again." });
      }
      return res.status(401).json({ message: "Invalid token. Please log in again." });
    }

    if (decoded.role !== "landlady") {
      return res.status(403).json({ message: "Access denied. Landlady account required." });
    }

    if (!decoded.exp) {
      return res.status(401).json({ message: "Token is missing an expiration claim." });
    }

    const expiresAt = new Date(decoded.exp * 1000);

    await RevokedToken.updateOne(
      { token },
      { $setOnInsert: { token, expiresAt } },
      { upsert: true }
    );

    return res.status(200).json({ message: "Logout successful." });
  } catch (err) {
    console.error("[LANDLADY LOGOUT ERROR]", err);
    return res.status(500).json({ message: "Server error during logout." });
  }
};
