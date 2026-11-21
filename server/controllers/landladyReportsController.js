// server/controllers/landladyReportsController.js
// L-019 | Landlady generates, views, and exports summarized financial and
//         operational reports for a chosen date period.
//
//   GET /              Unified report (financial + operational summary)
//   GET /financial     Detailed financial summary (collected, unpaid, overdue, by method)
//   GET /operational   Operational snapshot (units, tenants, reservations)
//   GET /export/csv    Detailed CSV export of approved payments for a date range
//   GET /export.csv    Alias for /export/csv (Rupert's reports.html uses this)
//
// Query params for all financial/export routes:
//   from / dateFrom   YYYY-MM-DD (inclusive)  default: first day of current month
//   to   / dateTo     YYYY-MM-DD (inclusive)  default: today

const Payment = require("../models/Payment");
const Billing = require("../models/Billing");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const Lease = require("../models/Lease");

const { reportPdf, exportFilename } = require("../utils/pdfDocuments");

const METHODS = ["cash", "qr", "bank"];

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Parse an ISO date string (YYYY-MM-DD). Throws on invalid input.
 */
function parseDateStrict(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must use YYYY-MM-DD format.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} must be a valid calendar date.`);
  }
  return date;
}

/**
 * Parse a date string (ISO or other). Returns null on failure.
 */
function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Resolve period from query. Accepts both ?from= and ?dateFrom= variants.
 */
function getPeriod(query) {
  const now = new Date();
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  // Accept from/dateFrom and to/dateTo
  const fromStr = query.from || query.dateFrom || null;
  const toStr = query.to || query.dateTo || null;

  const start = fromStr ? parseDateStrict(fromStr, "From date") : defaultFrom;
  const endDate = toStr ? parseDateStrict(toStr, "To date") : defaultTo;

  if (start > endDate) throw new Error("From date must be on or before to date.");

  const endExclusive = new Date(endDate);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  return { start, endDate, endExclusive };
}

function twoDecimals(n) {
  return Number((n || 0).toFixed(2));
}

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// ── Unified report builder (used by GET / and export routes) ───────────────
async function buildReport(period) {
  const [collectedPayments, bills, units, activeTenantIds] = await Promise.all([
    Payment.find({
      status: "approved",
      updatedAt: { $gte: period.start, $lt: period.endExclusive },
    }).select("amount method billing penaltyAmount").lean(),
    Billing.find({ billingMonth: { $gte: period.start, $lt: period.endExclusive } })
      .select("_id rentAmount utilityCharges applianceFees dueDate status")
      .lean(),
    Unit.find({}).select("status").lean(),
    Lease.distinct("tenant", { status: "active" }),
  ]);

  const breakdownByMethod = Object.fromEntries(METHODS.map((m) => [m, 0]));
  let totalCollected = 0;
  let penaltiesCollected = 0;
  const penaltyTrackingAvailable = collectedPayments.length > 0
    && collectedPayments.every((p) => Number.isFinite(p.penaltyAmount));

  for (const payment of collectedPayments) {
    const amount = Number(payment.amount) || 0;
    totalCollected += amount;
    if (Number.isFinite(payment.penaltyAmount)) penaltiesCollected += payment.penaltyAmount;
    if (Object.hasOwn(breakdownByMethod, payment.method)) breakdownByMethod[payment.method] += amount;
  }

  // Calculate unpaid / overdue balances
  const billIds = bills.map((b) => b._id);
  const approvedByBill = new Map();
  if (billIds.length) {
    const linkedPayments = await Payment.find({ billing: { $in: billIds }, status: "approved" })
      .select("billing amount").lean();
    for (const p of linkedPayments) {
      const key = String(p.billing);
      approvedByBill.set(key, (approvedByBill.get(key) || 0) + (Number(p.amount) || 0));
    }
  }

  let unpaid = 0;
  let overdue = 0;
  const now = new Date();
  for (const bill of bills) {
    const charges = (Number(bill.rentAmount) || 0)
      + (bill.utilityCharges || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
      + (bill.applianceFees || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const balance = Math.max(0, charges - (approvedByBill.get(String(bill._id)) || 0));
    if (!balance) continue;
    if (bill.status === "overdue" || new Date(bill.dueDate) < now) overdue += balance;
    else unpaid += balance;
  }

  const unitCounts = units.reduce((counts, u) => {
    if (u.status === "occupied") counts.occupied += 1;
    if (u.status === "available") counts.vacant += 1;
    if (u.status === "locked") counts.lockedReservations += 1;
    return counts;
  }, { occupied: 0, vacant: 0, lockedReservations: 0 });

  return {
    period: {
      from: period.start.toISOString().slice(0, 10),
      to: period.endDate.toISOString().slice(0, 10),
    },
    financial: {
      totalCollected,
      unpaid,
      overdue,
      penaltiesCollected: penaltyTrackingAvailable ? penaltiesCollected : null,
      penaltyTrackingAvailable,
      breakdownByMethod,
    },
    // Also expose as "summary" for backwards compat
    summary: {
      totalCollected,
      unpaid,
      overdue,
      breakdownByMethod,
    },
    operations: {
      occupiedUnits: unitCounts.occupied,
      vacantUnits: unitCounts.vacant,
      activeTenants: activeTenantIds.length,
      lockedReservations: unitCounts.lockedReservations,
    },
    operational: {
      occupiedUnits: unitCounts.occupied,
      vacantUnits: unitCounts.vacant,
      activeTenants: activeTenantIds.length,
      lockedReservations: unitCounts.lockedReservations,
    },
  };
}

function reportCsv(report) {
  const rows = [
    ["section", "metric", "value"],
    ["period", "from", report.period.from],
    ["period", "to", report.period.to],
    ["financial", "total_collected", report.financial.totalCollected],
    ["financial", "unpaid", report.financial.unpaid],
    ["financial", "overdue", report.financial.overdue],
    ["financial", "penalties_collected", report.financial.penaltyTrackingAvailable
      ? report.financial.penaltiesCollected
      : "not tracked"],
    ...METHODS.map((m) => ["payment_method", m, report.financial.breakdownByMethod[m]]),
    ["operations", "occupied_units", report.operations.occupiedUnits],
    ["operations", "vacant_units", report.operations.vacantUnits],
    ["operations", "active_tenants", report.operations.activeTenants],
    ["operations", "locked_reservations", report.operations.lockedReservations],
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

async function handleReport(req, res, format = "json") {
  try {
    const period = getPeriod(req.query);
    const report = await buildReport(period);
    if (format === "csv") {
      res.set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="landlady-report-${report.period.from}-to-${report.period.to}.csv"`,
      });
      return res.status(200).send(reportCsv(report));
    }
    if (format === "pdf") {
      const pdf = await reportPdf(report);
      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${exportFilename("landlady-report")}"`,
      });
      return res.status(200).send(pdf);
    }
    return res.status(200).json(report);
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("From date") || err.message.startsWith("To date") || err.message.includes("before"))) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[LANDLADY REPORT ERROR]", err);
    return res.status(500).json({ message: "Could not generate the report. Please try again." });
  }
}

// ── GET /api/landlady/reports (unified) ────────────────────────────────────
exports.getReport = (req, res) => handleReport(req, res);

// ── GET /api/landlady/reports/financial ────────────────────────────────────
// Detailed financial summary compatible with our reports.html widgets
exports.getFinancial = async (req, res) => {
  try {
    const now = new Date();
    const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const defaultTo = new Date();
    defaultTo.setUTCHours(23, 59, 59, 999);

    const fromStr = req.query.dateFrom || req.query.from || null;
    const toStr = req.query.dateTo || req.query.to || null;

    const fromDate = parseDate(fromStr) || defaultFrom;
    const toDate = parseDate(toStr) || defaultTo;

    if (fromDate > toDate) {
      return res.status(400).json({ message: "dateFrom must be before or equal to dateTo." });
    }

    const toDateEnd = new Date(toDate);
    toDateEnd.setUTCHours(23, 59, 59, 999);
    const dateFilter = { $gte: fromDate, $lte: toDateEnd };

    // Approved payments
    const collectedAgg = await Payment.aggregate([
      { $match: { status: "approved", createdAt: dateFilter } },
      { $group: { _id: "$method", total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);
    const byMethod = { cash: 0, qr: 0, bank: 0 };
    let collectedTotal = 0, collectedCount = 0;
    for (const row of collectedAgg) {
      byMethod[row._id] = twoDecimals(row.total);
      collectedTotal += row.total;
      collectedCount += row.count;
    }

    // Pending payments
    const pendingAgg = await Payment.aggregate([
      { $match: { status: "pending", createdAt: dateFilter } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);
    const pending = pendingAgg[0] || { total: 0, count: 0 };

    // Unpaid / overdue billing
    const unpaidAgg = await Billing.aggregate([
      { $match: { status: { $in: ["unpaid", "overdue"] }, createdAt: dateFilter } },
      { $addFields: { utilityTotal: { $sum: "$utilityCharges.amount" }, applianceTotal: { $sum: "$applianceFees.amount" } } },
      { $group: { _id: "$status", total: { $sum: { $add: ["$rentAmount", "$utilityTotal", "$applianceTotal"] } }, count: { $sum: 1 } } },
    ]);
    let unpaidTotal = 0, unpaidCount = 0, overdueTotal = 0, overdueCount = 0;
    for (const row of unpaidAgg) {
      if (row._id === "unpaid") { unpaidTotal = row.total; unpaidCount = row.count; }
      if (row._id === "overdue") { overdueTotal = row.total; overdueCount = row.count; }
    }

    // Penalties accrued
    const overdueBills = await Billing.find({ status: "overdue", createdAt: dateFilter })
      .select("dueDate gracePeriodDays penaltyPerDay").lean();
    const today = new Date();
    let penaltiesAccrued = 0;
    for (const bill of overdueBills) {
      const graceEnd = new Date(bill.dueDate);
      graceEnd.setDate(graceEnd.getDate() + (bill.gracePeriodDays || 0));
      const daysLate = Math.max(0, Math.ceil((today - graceEnd) / (1000 * 60 * 60 * 24)));
      penaltiesAccrued += daysLate * (bill.penaltyPerDay || 0);
    }

    return res.status(200).json({
      period: { from: fromDate.toISOString(), to: toDateEnd.toISOString() },
      collected: { total: twoDecimals(collectedTotal), count: collectedCount, byMethod },
      pending: { total: twoDecimals(pending.total), count: pending.count },
      unpaidBilling: { total: twoDecimals(unpaidTotal), count: unpaidCount },
      overdueBilling: { total: twoDecimals(overdueTotal), count: overdueCount },
      penaltiesAccrued: { total: twoDecimals(penaltiesAccrued) },
    });
  } catch (err) {
    console.error("[LANDLADY REPORTS FINANCIAL ERROR]", err);
    return res.status(500).json({ message: "Could not generate financial report." });
  }
};

// ── GET /api/landlady/reports/operational ──────────────────────────────────
exports.getOperational = async (req, res) => {
  try {
    const [unitAgg, tenantAgg, reservationAgg] = await Promise.all([
      Unit.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Tenant.aggregate([
        { $group: { _id: { $cond: [{ $eq: ["$isActive", false] }, "inactive", "active"] }, count: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: { type: "reservation", status: { $in: ["pending", "approved"] } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const unitCounts = { available: 0, occupied: 0, locked: 0, maintenance: 0 };
    let unitTotal = 0;
    for (const row of unitAgg) {
      if (row._id in unitCounts) unitCounts[row._id] = row.count;
      unitTotal += row.count;
    }

    const tenantCounts = { active: 0, inactive: 0 };
    let tenantTotal = 0;
    for (const row of tenantAgg) {
      tenantCounts[row._id] = row.count;
      tenantTotal += row.count;
    }

    const resCounts = { pending: 0, approved: 0 };
    for (const row of reservationAgg) { resCounts[row._id] = row.count; }

    return res.status(200).json({
      units: { total: unitTotal, available: unitCounts.available, occupied: unitCounts.occupied, locked: unitCounts.locked, maintenance: unitCounts.maintenance },
      tenants: { total: tenantTotal, active: tenantCounts.active, inactive: tenantCounts.inactive },
      reservations: { pending: resCounts.pending, approved: resCounts.approved },
    });
  } catch (err) {
    console.error("[LANDLADY REPORTS OPERATIONAL ERROR]", err);
    return res.status(500).json({ message: "Could not generate operational report." });
  }
};

// ── GET /api/landlady/reports/export/csv ───────────────────────────────────
// Detailed approved payments CSV
exports.exportDetailedCsv = async (req, res) => {
  try {
    const now = new Date();
    const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const fromStr = req.query.dateFrom || req.query.from || null;
    const toStr = req.query.dateTo || req.query.to || null;

    const fromDate = parseDate(fromStr) || defaultFrom;
    let toDate = parseDate(toStr) || new Date();
    toDate.setUTCHours(23, 59, 59, 999);

    if (fromDate > toDate) {
      return res.status(400).json({ message: "dateFrom must be before or equal to dateTo." });
    }

    const payments = await Payment.find({
      status: "approved",
      createdAt: { $gte: fromDate, $lte: toDate },
    })
      .populate("tenant", "firstName lastName email")
      .populate("billing", "billingMonth")
      .sort({ createdAt: -1 })
      .lean();

    const escape = (v) => {
      if (v === null || v === undefined) return "";
      const str = String(v);
      if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };

    const headers = ["Reference Number", "Date", "Tenant Name", "Tenant Email", "Type", "Method", "Amount (PHP)", "Billing Month"];
    const rows = payments.map((p) => {
      const tenantName = p.tenant ? `${p.tenant.firstName || ""} ${p.tenant.lastName || ""}`.trim() : "N/A";
      const billingMonth = p.billing && p.billing.billingMonth
        ? new Date(p.billing.billingMonth).toLocaleDateString("en-PH", { month: "long", year: "numeric" })
        : "N/A";
      return [
        escape(p.referenceNumber),
        escape(new Date(p.createdAt).toLocaleDateString("en-PH")),
        escape(tenantName),
        escape(p.tenant ? p.tenant.email : "N/A"),
        escape(p.type),
        escape(p.method),
        escape(Number(p.amount).toFixed(2)),
        escape(billingMonth),
      ].join(",");
    });

    const csv = [headers.join(","), ...rows].join("\r\n");
    const filename = `financial-report-${fromDate.toISOString().slice(0, 10)}-to-${toDate.toISOString().slice(0, 10)}.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send("\uFEFF" + csv); // UTF-8 BOM for Excel
  } catch (err) {
    console.error("[LANDLADY REPORTS CSV EXPORT ERROR]", err);
    return res.status(500).json({ message: "Could not export report." });
  }
};

// ── GET /api/landlady/reports/export.csv (alias for Rupert's UI) ───────────
exports.exportCsv = (req, res) => handleReport(req, res, "csv");

// ── GET /api/landlady/reports/export/pdf ───────────────────────────────────
exports.exportPdf = (req, res) => handleReport(req, res, "pdf");
