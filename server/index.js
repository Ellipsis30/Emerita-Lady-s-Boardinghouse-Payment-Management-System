require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");


const tenantAuthRouter = require("./routes/tenantAuth");
const passwordResetRouter = require("./routes/passwordReset");
const authRateLimiter = require("./middleware/authRateLimiter");



const tenantBillingRoutes = require("./routes/tenantBilling");
const tenantNotificationRoutes = require("./routes/tenantNotifications");

const path = require("path");

const tenantCashNoticeRoutes = require("./routes/tenantCashNotice");
const tenantDigitalPaymentRoutes = require("./routes/tenantDigitalPayment");
const tenantStatementRoutes = require("./routes/tenantStatement");
const tenantReceiptsRoutes = require("./routes/tenantReceipts");


const app = express();
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(express.static(path.join(__dirname, "..", "client")));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/tenant/auth", authRateLimiter);
app.use("/api/landlady/login", authRateLimiter);
app.use("/api/landlady/forgot-password", authRateLimiter);
app.use("/api/landlady/verify-reset-code", authRateLimiter);
app.use("/api/landlady/reset-password", authRateLimiter);

app.use("/api/landlady", require("./routes/landladyAuth"));
app.use("/api/landlady", require("./routes/landladyPasswordReset"));
app.use("/api/landlady/tenants", require("./routes/landladyTenants"));

app.use("/api/tenant/cash-notice", tenantCashNoticeRoutes);
app.use("/api/tenant/digital-payment", tenantDigitalPaymentRoutes);
app.use("/api/tenant/statement", tenantStatementRoutes);
app.use("/api/tenant/recent-receipts", tenantReceiptsRoutes);

app.get("/", (req, res) => {
  res.send("Emerita Boardinghouse server is running");
});


app.use("/api/tenant/auth", tenantAuthRouter);
app.use("/api/tenant/auth", passwordResetRouter);
app.use("/api/tenant/alerts", require("./routes/tenantAlerts"));
app.use("/api/tenant/billing", tenantBillingRoutes);
app.use("/api/tenant/notifications", tenantNotificationRoutes);
app.use("/api/tenant/cutoff", require("./routes/tenantCutoff"));
app.use("/api/tenant/receipts", require("./routes/tenantReceiptHistory"));
app.use("/api/tenant/profile", require("./routes/tenantProfile"));
app.use("/api/tenant/lease", require("./routes/tenantLease"));
app.use("/api/tenant/reservation", require("./routes/tenantReservation"));
app.use("/api/tenant/payment/qr", require("./routes/tenantQrPayment"));
app.use("/api/landlady/calendar", require("./routes/landladyCalendar"));

// ── FEATURE FLAGS: Admin API to toggle features ON/OFF ──
// Endpoint: GET/POST /api/admin/feature-flags
// Protected by landlady JWT (see routes/adminFeatureFlags.js)
app.use("/api/admin/feature-flags", require("./routes/adminFeatureFlags"));

// ── Database + Server ─────────────────────────────────────────────────────────
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    app.listen(5000, () => console.log("Server running on port 5000"));
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });