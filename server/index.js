require("dotenv").config();
const runtimeEnv = require("./config/runtimeEnv");
runtimeEnv.load();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");


const tenantAuthRouter = require("./routes/tenantAuth");
const passwordResetRouter = require("./routes/passwordReset");
const authRateLimiter = require("./middleware/authRateLimiter");
const { isEnabled, readFlags } = require("./config/featureFlags");
const startBillingReminderScheduler = require("./services/billingReminderScheduler");


const tenantBillingRoutes = require("./routes/tenantBilling");
const tenantNotificationRoutes = require("./routes/tenantNotifications");

const tenantCashNoticeRoutes = require("./routes/tenantCashNotice");
const tenantDigitalPaymentRoutes = require("./routes/tenantDigitalPayment");
const tenantStatementRoutes = require("./routes/tenantStatement");
const tenantReceiptHistoryRoutes = require("./routes/tenantReceiptHistory");

const landladyTransactions = require("./routes/landladyTransactions");
const landladyManualPayment = require("./routes/landladyManualPayment");
const landladyReceipts = require("./routes/landladyReceipts");
const landladyCalendar = require("./routes/landladyCalendar");
const landladyTenants = require("./routes/landladyTenants");
const landladyTenantRecords = require("./routes/landladyTenantRecords");
const landladyReminders = require("./routes/landladyReminders");
const landladyReservations = require("./routes/landladyReservations");

const app = express();
app.use(cors());
app.use(express.json());
const path = require("path");
app.use(express.static(path.join(__dirname, "..", "client-react", "dist")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/api/public/recaptcha-status", (req, res) => {
  const secret = process.env.RECAPTCHA_SECRET;
  return res.json({
    enabled: isEnabled("recaptcha") && Boolean(secret && secret.trim()),
    siteKey: runtimeEnv.getPublicConfig().recaptchaSiteKey,
  });
});

// Public, client-safe subset of flags. Lets browser pages skip external API
// calls (e.g. OpenStreetMap tiles) while the flag is switched OFF.
const PUBLIC_FLAGS = ["openstreetmap", "stripe", "google_auth", "recaptcha"];
app.get("/api/public/feature-flags", (req, res) => {
  const flags = readFlags();
  return res.json({
    ...Object.fromEntries(PUBLIC_FLAGS.map((key) => [key, flags[key] !== false])),
    openstreetmapTileUrl: runtimeEnv.getPublicConfig().openstreetmapTileUrl,
  });
});

// ── Routes ────────────────────────────────────────────────────────────────────
// Rate limiter: ONLY on sensitive auth endpoints (login, password reset) — NOT on dashboard management APIs
app.use("/api/tenant/auth", authRateLimiter);
app.use([
  "/api/auth/login",
  "/api/landlady/login",
  "/api/landlady/forgot-password",
  "/api/landlady/verify-reset-code",
  "/api/landlady/reset-password",
], authRateLimiter);

app.use("/api/landlady", require("./routes/landladyAuth"));
app.use("/api/landlady", require("./routes/landladyPasswordReset"));
app.use("/api/landlady/transactions", landladyTransactions);
app.use("/api/landlady/manual-payments", landladyManualPayment);
app.use("/api/landlady/receipts", landladyReceipts);
app.use("/api/landlady/tenants", require("./routes/landladyTenants"));
app.use("/api/landlady/units", require("./routes/landladyUnits"));
app.use("/api/landlady/audit-log", require("./routes/landladyAuditLog"));
app.use("/api/landlady/reports", require("./routes/landladyReports"));
app.use("/api/landlady/payments", require("./routes/landladyPayments"));
app.use("/api/landlady/calendar", require("./routes/landladyCalendar"));
app.use("/api/landlady/tenants", landladyTenantRecords); // L-017 (after L-008 so its GET / stays the list)
app.use("/api/landlady/reminders", landladyReminders); // L-016
app.use("/api/landlady/reservations", landladyReservations); // L-018
app.use("/api/landlady/notifications", require("./routes/adminNotifications"));
app.use("/api/landlady", require("./routes/landladyPaymentQr"));
app.use("/api/landlady", require("./routes/landladyBillReview"));
app.use("/api/landlady", require("./routes/landladyApplianceFees"));
app.use("/api/landlady", require("./routes/landladyBillingSettings"));

app.use("/api/tenant/cash-notice", tenantCashNoticeRoutes);
app.use("/api/tenant/digital-payment", tenantDigitalPaymentRoutes);
app.use("/api/tenant/statement", tenantStatementRoutes);
app.use("/api/tenant/receipts", tenantReceiptHistoryRoutes);

app.get("/", (req, res) => {
  res.send("Emerita Boardinghouse server is running");
});

app.use("/api/tenant/auth", tenantAuthRouter);
app.use("/api/tenant/auth", passwordResetRouter);
app.use("/api/auth", require("./routes/unifiedAuth"));
app.use("/api/tenant/alerts", require("./routes/tenantAlerts"));
app.use("/api/tenant/billing", tenantBillingRoutes);
app.use("/api/tenant/notifications", tenantNotificationRoutes);
app.use("/api/tenant/cutoff", require("./routes/tenantCutoff"));
app.use("/api/tenant/profile", require("./routes/tenantProfile"));
app.use("/api/tenant/lease", require("./routes/tenantLease"));
app.use("/api/tenant/reservation", require("./routes/tenantReservation"));
app.use("/api/tenant/payment/qr", require("./routes/tenantQrPayment"));
app.use("/api/tenant/stripe", require("./routes/tenantStripePayment"));

// ── FEATURE FLAGS: Admin API to toggle features ON/OFF ──
// Endpoint: GET/POST /api/admin/feature-flags
// Protected by landlady JWT (see routes/adminFeatureFlags.js)
app.use("/api/admin/feature-flags", require("./routes/adminFeatureFlags"));
app.use("/api/admin/env-config", require("./routes/adminEnvConfig"));
app.use("/api/developer-approval", require("./routes/developerApproval"));
app.use("/api/admin/admins", require("./routes/adminUsers"));

// -- L-019: Financial & Operational Reports ----------------------------------
app.use("/api/landlady/reports",    require("./routes/landladyReports"));

// -- L-020: Audit Log Viewer -------------------------------------------------
app.use("/api/landlady/audit-log",  require("./routes/landladyAuditLog"));

// ── SPA fallback: React Router owns every non-API GET ─────────────────────────
const spaIndex = path.join(__dirname, "..", "client-react", "dist", "index.html");
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api") || req.path.startsWith("/uploads")) return next();
  if (!req.accepts("html")) return next();
  res.sendFile(spaIndex);
});

// ── Database + Server ─────────────────────────────────────────────────────────
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    startBillingReminderScheduler();
    app.listen(5000, () => console.log("Server running on port 5000"));
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });