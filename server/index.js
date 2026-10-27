require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");


const tenantAuthRouter = require("./routes/tenantAuth");
const passwordResetRouter = require("./routes/passwordReset");
const authRateLimiter = require("./middleware/authRateLimiter");


const tenantBillingRoutes = require("./routes/tenantBilling");
const tenantNotificationRoutes = require("./routes/tenantNotifications");

const tenantCashNoticeRoutes = require("./routes/tenantCashNotice");
const tenantDigitalPaymentRoutes = require("./routes/tenantDigitalPayment");
const tenantStatementRoutes = require("./routes/tenantStatement");
const tenantReceiptsRoutes = require("./routes/tenantReceipts");

const landladyTransactions = require("./routes/landladyTransactions");
const landladyManualPayment = require("./routes/landladyManualPayment");
const landladyReceipts = require("./routes/landladyReceipts");

const app = express();
app.use(cors());
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/tenant/auth", authRateLimiter);
app.use("/api/landlady/login", authRateLimiter);
app.use("/api/landlady/forgot-password", authRateLimiter);
app.use("/api/landlady/verify-reset-code", authRateLimiter);
app.use("/api/landlady/reset-password", authRateLimiter);

app.use("/api/landlady", require("./routes/landladyAuth"));
app.use("/api/landlady", require("./routes/landladyPasswordReset"));
app.use("/api/landlady/transactions", landladyTransactions);
app.use("/api/landlady/manual-payments", landladyManualPayment);
app.use("/api/landlady/receipts", landladyReceipts);
app.use("/api/landlady/tenants", require("./routes/landladyTenants"));
app.use("/api/landlady/audit-log", require("./routes/landladyAuditLog"));
app.use("/api/landlady/reports", require("./routes/landladyReports"));
app.use("/api/landlady/payments", require("./routes/landladyPayments"));
app.use("/api/landlady/calendar", require("./routes/landladyCalendar"));

app.use("/api/tenant/cash-notice", tenantCashNoticeRoutes);
app.use("/api/tenant/digital-payment", tenantDigitalPaymentRoutes);
app.use("/api/tenant/statement", tenantStatementRoutes);
app.use("/api/tenant/receipts", tenantReceiptsRoutes);

app.get("/", (req, res) => {
  res.send("Emerita Boardinghouse server is running");
});

app.use("/api/tenant/auth", tenantAuthRouter);
app.use("/api/tenant/auth", passwordResetRouter);
app.use("/api/tenant/alerts", require("./routes/tenantAlerts"));
app.use("/api/tenant/billing", tenantBillingRoutes);
app.use("/api/tenant/notifications", tenantNotificationRoutes);
app.use("/api/tenant/cutoff", require("./routes/tenantCutoff"));
app.use("/api/tenant/profile", require("./routes/tenantProfile"));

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