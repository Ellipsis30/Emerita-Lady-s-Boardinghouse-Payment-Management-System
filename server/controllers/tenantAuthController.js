const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");

const Tenant = require("../models/Tenant");
const TenantLoginAttempt = require("../models/TenantLoginAttempt");
const RevokedToken = require("../models/RevokedToken");
const sendEmail = require("../utils/sendEmail");
const logActivity = require("../utils/logActivity");
const { isEnabled } = require("../config/featureFlags");

const googleOAuthClient = new OAuth2Client();

// Record every tenant access attempt (success or failure) without ever
// letting an audit write failure block the login flow.
function recordAttempt(req, { tenantId = null, identifierUsed, isSuccessful, failureReason = null, recaptchaPassed = null }) {
  return TenantLoginAttempt.create({
    tenantId,
    identifierUsed,
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    recaptchaPassed,
    isSuccessful,
    failureReason,
  }).catch((err) => console.error("[TENANT LOGIN ATTEMPT WRITE ERROR]", err));
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Generate a random 6-digit OTP string
// ─────────────────────────────────────────────────────────────────────────────
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: Build the OTP email HTML template
// ─────────────────────────────────────────────────────────────────────────────
const otpEmailTemplate = (firstName, otp) => `
  <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; border: 1px solid #e5e7eb; border-radius: 8px;">
    <h2 style="color: #1f2937; margin-bottom: 8px;">Hello, ${firstName}!</h2>
    <p style="color: #4b5563; margin-bottom: 24px;">
      Use the verification code below to complete your login to
      <strong>Emerita Boardinghouse</strong>.
    </p>
    <div style="background: #f3f4f6; border-radius: 8px; padding: 24px; text-align: center; margin-bottom: 24px;">
      <span style="font-size: 40px; font-weight: bold; letter-spacing: 12px; color: #111827;">${otp}</span>
    </div>
    <p style="color: #6b7280; font-size: 14px;">
      This code is valid for <strong>10 minutes</strong>. Do not share it with anyone.
    </p>
    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
    <p style="color: #9ca3af; font-size: 12px; text-align: center;">
      Emerita Lady's Boardinghouse &mdash; Payment Management System
    </p>
  </div>
`;

// ─────────────────────────────────────────────────────────────────────────────
// T-001 | POST /api/tenant/auth/register
// Tenant provides: firstName, lastName, email, password
// ─────────────────────────────────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    // --- Basic validation ---
    if (!firstName || !lastName || !email || !password) {
      return res
        .status(400)
        .json({ message: "First name, last name, email, and password are required." });
    }

    // --- Check if email is already taken ---
    const existing = await Tenant.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    // --- Hash the password (10 salt rounds) ---
    const hashedPassword = await bcrypt.hash(password, 10);

    // --- Create and save the new tenant ---
    const tenant = new Tenant({
      firstName,
      lastName,
      email,
      password: hashedPassword,
    });

    await tenant.save();

    return res.status(201).json({ message: "Registration successful. You can now log in." });
  } catch (err) {
    console.error("[REGISTER ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// T-002 | POST /api/tenant/auth/login
// Step 1 of 2: verify credentials → generate OTP → send email
// ─────────────────────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    // --- Basic validation ---
    if (!identifier || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    // --- Find tenant by email only ---
    const tenant = await Tenant.findOne({ email: identifier.toLowerCase().trim() });
    if (!tenant) {
      await recordAttempt(req, {
        identifierUsed: identifier,
        isSuccessful: false,
        failureReason: "Unknown email",
        recaptchaPassed: true,
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }

    // --- Verify password ---
    const isMatch = await bcrypt.compare(password, tenant.password);
    if (!isMatch) {
      await recordAttempt(req, {
        tenantId: tenant._id,
        identifierUsed: identifier,
        isSuccessful: false,
        failureReason: "Invalid password",
        recaptchaPassed: true,
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }

    // --- Block deactivated tenant accounts (e.g. demoted admins) ---
    if (tenant.isActive === false) {
      await recordAttempt(req, {
        tenantId: tenant._id,
        identifierUsed: identifier,
        isSuccessful: false,
        failureReason: "Account deactivated",
        recaptchaPassed: true,
      });
      return res.status(403).json({
        message: "This tenant account has been deactivated. Please contact the landlady.",
      });
    }

    // --- Generate a 6-digit OTP and set 10-minute expiry ---
    const otp = generateOTP();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

    tenant.otp = otp;
    tenant.otpExpires = otpExpires;
    await tenant.save();

    // --- Send the OTP to the tenant's email ---
    await sendEmail({
      to: tenant.email,
      subject: "Your Emerita Boardinghouse Login Code",
      html: otpEmailTemplate(tenant.firstName, otp),
    });

    // --- Check if tenant has an active unpaid/overdue bill with cut-off notice (T-012) ---
    let cutoffNotice = null;
    try {
      const Billing = require("../models/Billing");
      const unpaidBill = await Billing.findOne({
        tenant: tenant._id,
        status: { $in: ["unpaid", "overdue"] },
      }).sort({ dueDate: 1 });

      if (unpaidBill) {
        const now = new Date();
        const daysLeft = unpaidBill.cutOffDate
          ? Math.ceil(
            (Date.UTC(
              unpaidBill.cutOffDate.getUTCFullYear(),
              unpaidBill.cutOffDate.getUTCMonth(),
              unpaidBill.cutOffDate.getUTCDate()
            ) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
            (24 * 60 * 60 * 1000)
          )
          : null;
        const utilityTotal = (unpaidBill.utilityCharges || []).reduce(
          (sum, item) => sum + (item.amount || 0),
          0
        );
        const applianceTotal = (unpaidBill.applianceFees || []).reduce(
          (sum, item) => sum + (item.amount || 0),
          0
        );

        // Only show cut-off banner when the deadline of billing is near (5 days or fewer before cut-off, or already overdue)
        const isNearCutoff = daysLeft !== null && daysLeft <= 5;

        cutoffNotice = {
          show: isNearCutoff,
          cutOffDate: unpaidBill.cutOffDate,
          daysLeft,
          dueDate: unpaidBill.dueDate,
          amountDue: unpaidBill.rentAmount + applianceTotal + utilityTotal,
          message: unpaidBill.cutOffDate
            ? daysLeft < 0
              ? `Your bill is unpaid and its cut-off date has passed (${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"} overdue).`
              : daysLeft === 0
              ? "Your cut-off date is TODAY. Please pay immediately to prevent cut-off."
              : `Your bill is unpaid. ${daysLeft} day${daysLeft === 1 ? "" : "s"} remain until cut-off.`
            : "Your bill is unpaid. Please pay to avoid cut-off.",
        };
      }
    } catch (errCutoff) {
      console.error("[LOGIN CUTOFF LOOKUP ERROR]", errCutoff);
    }

    return res.status(200).json({
      message: `A 6-digit verification code has been sent to ${tenant.email}.`,
      cutoffNotice,
    });
  } catch (err) {
    console.error("[LOGIN ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// T-003B | POST /api/tenant/auth/resend-otp
// Resends a fresh 6-digit OTP to the tenant's email
// ─────────────────────────────────────────────────────────────────────────────
exports.resendOtp = async (req, res) => {
  try {
    const { identifier, email } = req.body;
    const accountIdentifier = (identifier || email || "").toLowerCase().trim();

    if (!accountIdentifier) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const tenant = await Tenant.findOne({ email: accountIdentifier });
    if (!tenant) {
      return res.status(404).json({ message: "No tenant account found with this email." });
    }

    // Generate fresh OTP
    const otp = generateOTP();
    tenant.otp = otp;
    tenant.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await tenant.save();

    await sendEmail({
      to: tenant.email,
      subject: "Your Emerita Boardinghouse Login Code (Resent)",
      html: otpEmailTemplate(tenant.firstName, otp),
    });

    return res.status(200).json({
      message: `A fresh 6-digit verification code was sent to ${tenant.email}.`,
    });
  } catch (err) {
    console.error("[RESEND OTP ERROR]", err);
    return res.status(500).json({ message: "Server error resending verification code." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// T-003 | POST /api/tenant/auth/verify-otp
// Step 2 of 2: verify OTP → issue JWT
// ─────────────────────────────────────────────────────────────────────────────
exports.verifyOtp = async (req, res) => {
  try {
    const { email, identifier, otp } = req.body;
    const accountIdentifier = (identifier || email || "").toLowerCase().trim();

    // --- Basic validation ---
    if (!accountIdentifier || !otp) {
      return res.status(400).json({ message: "Email address and OTP code are required." });
    }

    // --- Find tenant by email ---
    const tenant = await Tenant.findOne({ email: accountIdentifier });
    if (!tenant || !tenant.otp) {
      await recordAttempt(req, {
        tenantId: tenant?._id || null,
        identifierUsed: accountIdentifier,
        isSuccessful: false,
        failureReason: "No pending verification",
      });
      return res.status(400).json({ message: "No pending verification found for this account." });
    }

    // --- Block deactivated tenant accounts before issuing a token ---
    if (tenant.isActive === false) {
      await recordAttempt(req, {
        tenantId: tenant._id,
        identifierUsed: accountIdentifier,
        isSuccessful: false,
        failureReason: "Account deactivated",
      });
      return res.status(403).json({
        message: "This tenant account has been deactivated. Please contact the landlady.",
      });
    }

    // --- Check if OTP has expired ---
    if (new Date() > tenant.otpExpires) {
      // Clear the expired OTP
      tenant.otp = null;
      tenant.otpExpires = null;
      await tenant.save();
      await recordAttempt(req, {
        tenantId: tenant._id,
        identifierUsed: accountIdentifier,
        isSuccessful: false,
        failureReason: "Verification code expired",
      });
      return res.status(400).json({ message: "Verification code has expired. Please log in again." });
    }

    // --- Check if OTP matches ---
    if (tenant.otp !== otp) {
      await recordAttempt(req, {
        tenantId: tenant._id,
        identifierUsed: accountIdentifier,
        isSuccessful: false,
        failureReason: "Invalid verification code",
      });
      return res.status(400).json({ message: "Invalid verification code." });
    }

    // --- OTP is valid: clear it and issue JWT ---
    tenant.otp = null;
    tenant.otpExpires = null;
    await tenant.save();

    const token = jwt.sign(
      {
        id: tenant._id,
        email: tenant.email,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        avatar: tenant.avatar || null,
        role: "tenant",
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    await logActivity(req, {
      actor: { type: "tenant", id: tenant._id },
      action: "tenant.login",
      description: `${tenant.firstName} ${tenant.lastName} signed in.`,
      target: `Tenant ${tenant._id}`,
    });

    await recordAttempt(req, {
      tenantId: tenant._id,
      identifierUsed: accountIdentifier,
      isSuccessful: true,
    });

    return res.status(200).json({
      message: "Login successful.",
      token,
      tenant: {
        id: tenant._id,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        email: tenant.email,
        avatar: tenant.avatar || null,
      },
    });
  } catch (err) {
    console.error("[VERIFY OTP ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// T-008 | POST /api/tenant/auth/logout
// Invalidates the current JWT by storing it in the RevokedToken collection.
// authTenant middleware will deny any subsequent request that presents this token.
// ─────────────────────────────────────────────────────────────────────────────
exports.logout = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader.split(" ")[1];

    // Decode without re-verifying (authTenant already verified it above)
    const decoded = jwt.decode(token);

    // Persist the revoked token; expiry mirrors the token's own `exp` claim
    // so the TTL index on RevokedToken cleans it up automatically afterwards.
    const expiresAt = new Date(decoded.exp * 1000);

    await RevokedToken.create({ token, expiresAt });

    // L-020: Log tenant logout
    logActivity(req, {
      actor: { type: "tenant", id: req.tenant.id },
      action: "tenant_logout",
      description: "Tenant logged out.",
      target: null,
    }).catch(() => { });

    return res.status(200).json({ message: "Logged out successfully." });
  } catch (err) {
    console.error("[LOGOUT ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tenant/auth/google-config
// Exposes the Google OAuth Client ID to the frontend (from .env)
// ─────────────────────────────────────────────────────────────────────────────
exports.googleConfig = (req, res) => {
  const enabled = isEnabled("google_auth");
  return res.json({
    clientId: enabled ? (process.env.GOOGLE_CLIENT_ID || "") : "",
    enabled,
    configured: Boolean(process.env.GOOGLE_CLIENT_ID),
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tenant/auth/google
// Authenticates or auto-registers a tenant using Google Identity Services (OAuth 2.0 / JWT)
// ─────────────────────────────────────────────────────────────────────────────
exports.google = async (req, res) => {
  try {
    if (!isEnabled("google_auth")) {
      return res.status(503).json({
        message: "Google Sign-In is temporarily disabled by the administrator via technical settings.",
      });
    }

    const { credential } = req.body;

    if (typeof credential !== "string" || !credential.trim()) {
      return res.status(400).json({ message: "Google credential token is required." });
    }

    if (!process.env.GOOGLE_CLIENT_ID) {
      return res.status(503).json({ message: "Google Sign-In is not configured on the server." });
    }

    let googleProfile;
    try {
      const ticket = await googleOAuthClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      googleProfile = ticket.getPayload();
    } catch (verifyErr) {
      console.warn("[GOOGLE AUTH] ID token verification failed:", verifyErr.message);
      return res.status(401).json({ message: "Google verification failed. Token is invalid or expired." });
    }

    if (!googleProfile?.email || googleProfile.email_verified !== true) {
      return res.status(401).json({ message: "Google did not provide a verified email address." });
    }

    const email = googleProfile.email.trim().toLowerCase();
    const firstName = googleProfile.given_name || (googleProfile.name ? googleProfile.name.split(" ")[0] : "Tenant");
    const lastName = googleProfile.family_name || (googleProfile.name ? googleProfile.name.split(" ").slice(1).join(" ") : "User");
    const avatar = googleProfile.picture || null;

    // 2. Find or auto-register tenant in MongoDB
    let tenant = await Tenant.findOne({ email });

    if (!tenant) {
      // Auto-register new Google user with a secure random hashed password
      const randomPassword = crypto.randomBytes(24).toString("hex");
      const hashedPassword = await bcrypt.hash(randomPassword, 10);

      tenant = await Tenant.create({
        firstName: firstName || "Google",
        lastName: lastName || "User",
        email,
        password: hashedPassword,
        authProvider: "google",
        avatar: avatar || null,
        isActive: true,
      });

      await logActivity(req, {
        actor: { type: "tenant", id: tenant._id },
        action: "tenant.register.google",
        description: `${tenant.firstName} ${tenant.lastName} registered via Google Sign-In.`,
        target: `Tenant ${tenant._id}`,
      });
    } else {
      // Tenant already exists
      if (tenant.isActive === false) {
        return res.status(403).json({
          message: "This tenant account has been deactivated. Please contact the landlady.",
        });
      }

      // Update avatar if provided
      if (avatar && tenant.avatar !== avatar) {
        tenant.avatar = avatar;
        await tenant.save();
      }
    }

    // 3. Issue standard 7-day session JWT
    const token = jwt.sign(
      {
        id: tenant._id,
        email: tenant.email,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        role: "tenant",
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    await logActivity(req, {
      actor: { type: "tenant", id: tenant._id },
      action: "tenant.login.google",
      description: `${tenant.firstName} ${tenant.lastName} signed in via Google.`,
      target: `Tenant ${tenant._id}`,
    });

    return res.status(200).json({
      message: "Google Sign-In successful.",
      token,
      tenant: {
        id: tenant._id,
        firstName: tenant.firstName,
        lastName: tenant.lastName,
        email: tenant.email,
        avatar: tenant.avatar,
        authProvider: tenant.authProvider,
      },
    });
  } catch (err) {
    console.error("[GOOGLE AUTH ERROR]", err);
    return res.status(500).json({ message: "Server error during Google Sign-In. Please try again." });
  }
};
