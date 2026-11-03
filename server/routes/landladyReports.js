// server/routes/landladyReports.js
// L-019 | Landlady generates, views, and exports summarized financial and
//         operational reports for a chosen date period.
//
// Mounted at: /api/landlady/reports
//
//   GET /financial   Financial summary (collected, unpaid, overdue, by method)
//   GET /operational Operational snapshot (units, tenants, reservations)
//   GET /export/csv  CSV export of the financial report for a date range

const express    = require("express");
const router     = express.Router();

const Payment    = require("../models/Payment");
const Billing    = require("../models/Billing");
const Tenant     = require("../models/Tenant");
const Unit       = require("../models/Unit");
const authLandlady = require("../middleware/authLandlady");

// All endpoints require landlady authentication
router.use(authLandlady);

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Parse an ISO date string. Returns null on failure.
 */
function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Build a createdAt range filter from dateFrom / dateTo query params.
 * dateTo is extended to the end of that calendar day.
 */
function buildDateFilter(dateFrom, dateTo) {
  const filter = {};
  const from = parseDate(dateFrom);
  const to   = parseDate(dateTo);

  if (!from && !to) return null;          // No date range – caller decides what to do

  if (from) filter.$gte = from;
  if (to) {
    const end = new Date(to);
    end.setUTCHours(23, 59, 59, 999);
    filter.$lte = end;
  }
  return filter;
}

/**
 * Format a number as Philippine Peso string (no ₱ symbol – let the UI handle that).
 */
function twoDecimals(n) {
  return Number((n || 0).toFixed(2));
}

// ── GET /api/landlady/reports/financial ────────────────────────────────────────
// Financial summary for a chosen period.
//
// Query params:
//   dateFrom  ISO date (inclusive)  default: first day of current month
//   dateTo    ISO date (inclusive)  default: today
//
// Response:
//   period            { from, to }
//   collected         { total, byMethod: { cash, qr, bank } }
//   pending           { total, count }
//   unpaidBilling     { total, count }  (billing records still unpaid/overdue)
//   overdueBilling    { total, count }
//   penaltiesAccrued  { total }         (sum of penaltyPerDay * daysLate on overdue bills)
router.get("/financial", async (req, res) => {
  try {
    // Default: current calendar month
    const now = new Date();
    const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const defaultTo   = new Date();
    defaultTo.setUTCHours(23, 59, 59, 999);

    const fromDate = parseDate(req.query.dateFrom) || defaultFrom;
    const toDate   = parseDate(req.query.dateTo)   || defaultTo;

    if (fromDate > toDate) {
      return res.status(400).json({ message: "dateFrom must be before or equal to dateTo." });
    }

    // Extend toDate to end of day
    const toDateEnd = new Date(toDate);
    toDateEnd.setUTCHours(23, 59, 59, 999);

    const dateFilter = { $gte: fromDate, $lte: toDateEnd };

    // ── 1. Approved Payments (collected) ───────────────────────────────────────
    const collectedAgg = await Payment.aggregate([
      {
        $match: {
          status: "approved",
          createdAt: dateFilter,
        },
      },
      {
        $group: {
          _id:      "$method",
          total:    { $sum: "$amount" },
          count:    { $sum: 1 },
        },
      },
    ]);

    const byMethod = { cash: 0, qr: 0, bank: 0 };
    let collectedTotal = 0;
    let collectedCount = 0;
    for (const row of collectedAgg) {
      byMethod[row._id] = twoDecimals(row.total);
      collectedTotal   += row.total;
      collectedCount   += row.count;
    }

    // ── 2. Pending Payments ────────────────────────────────────────────────────
    const pendingAgg = await Payment.aggregate([
      { $match: { status: "pending", createdAt: dateFilter } },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);
    const pending = pendingAgg[0] || { total: 0, count: 0 };

    // ── 3. Billing Records: unpaid & overdue amounts ───────────────────────────
    // (billing records created within the period, not necessarily paid)
    const unpaidAgg = await Billing.aggregate([
      {
        $match: {
          status: { $in: ["unpaid", "overdue"] },
          createdAt: dateFilter,
        },
      },
      {
        $addFields: {
          utilityTotal:    { $sum: "$utilityCharges.amount" },
          applianceTotal:  { $sum: "$applianceFees.amount" },
        },
      },
      {
        $group: {
          _id:     "$status",
          total:   { $sum: { $add: ["$rentAmount", "$utilityTotal", "$applianceTotal"] } },
          count:   { $sum: 1 },
        },
      },
    ]);

    let unpaidTotal = 0, unpaidCount = 0, overdueTotal = 0, overdueCount = 0;
    for (const row of unpaidAgg) {
      if (row._id === "unpaid") {
        unpaidTotal = row.total;
        unpaidCount = row.count;
      } else if (row._id === "overdue") {
        overdueTotal = row.total;
        overdueCount = row.count;
      }
    }

    // ── 4. Penalties accrued (overdue bills in period) ─────────────────────────
    const overdueBills = await Billing.find({
      status: "overdue",
      createdAt: dateFilter,
    })
      .select("dueDate gracePeriodDays penaltyPerDay")
      .lean();

    const today = new Date();
    let penaltiesAccrued = 0;
    for (const bill of overdueBills) {
      const graceEnd = new Date(bill.dueDate);
      graceEnd.setDate(graceEnd.getDate() + (bill.gracePeriodDays || 0));
      const daysLate = Math.max(
        0,
        Math.ceil((today - graceEnd) / (1000 * 60 * 60 * 24))
      );
      penaltiesAccrued += daysLate * (bill.penaltyPerDay || 0);
    }

    return res.status(200).json({
      period: {
        from: fromDate.toISOString(),
        to:   toDateEnd.toISOString(),
      },
      collected: {
        total:    twoDecimals(collectedTotal),
        count:    collectedCount,
        byMethod: {
          cash: byMethod.cash,
          qr:   byMethod.qr,
          bank: byMethod.bank,
        },
      },
      pending: {
        total: twoDecimals(pending.total),
        count: pending.count,
      },
      unpaidBilling: {
        total: twoDecimals(unpaidTotal),
        count: unpaidCount,
      },
      overdueBilling: {
        total: twoDecimals(overdueTotal),
        count: overdueCount,
      },
      penaltiesAccrued: {
        total: twoDecimals(penaltiesAccrued),
      },
    });
  } catch (err) {
    console.error("[LANDLADY REPORTS FINANCIAL ERROR]", err);
    return res.status(500).json({ message: "Could not generate financial report." });
  }
});

// ── GET /api/landlady/reports/operational ──────────────────────────────────────
// Operational snapshot (current state, not period-based).
//
// Response:
//   units     { total, available, occupied, locked, maintenance }
//   tenants   { total, active, inactive }
//   reservations { pending, approved }
router.get("/operational", async (req, res) => {
  try {
    const [unitAgg, tenantAgg, reservationAgg] = await Promise.all([
      // Unit counts by status
      Unit.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),

      // Tenant active / inactive counts
      Tenant.aggregate([
        {
          $group: {
            _id:   { $cond: [{ $eq: ["$isActive", false] }, "inactive", "active"] },
            count: { $sum: 1 },
          },
        },
      ]),

      // Reservation payment counts by status
      Payment.aggregate([
        { $match: { type: "reservation", status: { $in: ["pending", "approved"] } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    // Flatten unit aggregation
    const unitCounts = { available: 0, occupied: 0, locked: 0, maintenance: 0 };
    let unitTotal = 0;
    for (const row of unitAgg) {
      if (row._id in unitCounts) unitCounts[row._id] = row.count;
      unitTotal += row.count;
    }

    // Flatten tenant aggregation
    const tenantCounts = { active: 0, inactive: 0 };
    let tenantTotal = 0;
    for (const row of tenantAgg) {
      tenantCounts[row._id] = row.count;
      tenantTotal           += row.count;
    }

    // Flatten reservation aggregation
    const resCounts = { pending: 0, approved: 0 };
    for (const row of reservationAgg) {
      resCounts[row._id] = row.count;
    }

    return res.status(200).json({
      units: {
        total:       unitTotal,
        available:   unitCounts.available,
        occupied:    unitCounts.occupied,
        locked:      unitCounts.locked,
        maintenance: unitCounts.maintenance,
      },
      tenants: {
        total:    tenantTotal,
        active:   tenantCounts.active,
        inactive: tenantCounts.inactive,
      },
      reservations: {
        pending:  resCounts.pending,
        approved: resCounts.approved,
      },
    });
  } catch (err) {
    console.error("[LANDLADY REPORTS OPERATIONAL ERROR]", err);
    return res.status(500).json({ message: "Could not generate operational report." });
  }
});

// ── GET /api/landlady/reports/export/csv ──────────────────────────────────────
// CSV export of approved payments for a date range.
//
// Query params: dateFrom, dateTo (same as /financial)
// Returns: text/csv attachment
router.get("/export/csv", async (req, res) => {
  try {
    const now = new Date();
    const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const fromDate = parseDate(req.query.dateFrom) || defaultFrom;
    let toDate     = parseDate(req.query.dateTo)   || new Date();
    toDate.setUTCHours(23, 59, 59, 999);

    if (fromDate > toDate) {
      return res.status(400).json({ message: "dateFrom must be before or equal to dateTo." });
    }

    const payments = await Payment.find({
      status:    "approved",
      createdAt: { $gte: fromDate, $lte: toDate },
    })
      .populate("tenant",  "firstName lastName email")
      .populate("billing", "billingMonth")
      .sort({ createdAt: -1 })
      .lean();

    // Build CSV
    const escape = (v) => {
      if (v === null || v === undefined) return "";
      const str = String(v);
      // Wrap in quotes if contains comma, quote, or newline
      if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };

    const headers = [
      "Reference Number",
      "Date",
      "Tenant Name",
      "Tenant Email",
      "Type",
      "Method",
      "Amount (PHP)",
      "Billing Month",
    ];

    const rows = payments.map((p) => {
      const tenantName = p.tenant
        ? `${p.tenant.firstName || ""} ${p.tenant.lastName || ""}`.trim()
        : "N/A";
      const billingMonth = p.billing && p.billing.billingMonth
        ? new Date(p.billing.billingMonth).toLocaleDateString("en-PH", {
            month: "long",
            year:  "numeric",
          })
        : "N/A";

      return [
        escape(p.referenceNumber),
        escape(new Date(p.createdAt).toLocaleDateString("en-PH")),
        escape(tenantName),
        escape(p.tenant ? p.tenant.email : "N/A"),
        escape(p.type),
        escape(p.method),
        escape(p.amount.toFixed(2)),
        escape(billingMonth),
      ].join(",");
    });

    const csv = [headers.join(","), ...rows].join("\r\n");

    const filename = `financial-report-${fromDate.toISOString().slice(0, 10)}-to-${toDate.toISOString().slice(0, 10)}.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send("\uFEFF" + csv); // UTF-8 BOM for Excel compatibility
  } catch (err) {
    console.error("[LANDLADY REPORTS CSV EXPORT ERROR]", err);
    return res.status(500).json({ message: "Could not export report." });
  }
});

module.exports = router;

