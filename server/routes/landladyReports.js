const express = require("express");
const Billing = require("../models/Billing");
const Lease = require("../models/Lease");
const Payment = require("../models/Payment");
const Unit = require("../models/Unit");
const authLandlady = require("../middleware/authLandlady");

const router = express.Router();
const METHODS = ["cash", "qr", "bank"];

function parseDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must use YYYY-MM-DD format.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} must be a valid calendar date.`);
  }
  return date;
}

function getPeriod(query) {
  const now = new Date();
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const start = query.from === undefined ? defaultFrom : parseDate(query.from, "From date");
  const endDate = query.to === undefined
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    : parseDate(query.to, "To date");
  if (start > endDate) throw new Error("From date must be on or before to date.");
  const endExclusive = new Date(endDate);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  return { start, endDate, endExclusive };
}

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

  const breakdownByMethod = Object.fromEntries(METHODS.map((method) => [method, 0]));
  let totalCollected = 0;
  let penaltiesCollected = 0;
  const penaltyTrackingAvailable = collectedPayments.length > 0
    && collectedPayments.every((payment) => Number.isFinite(payment.penaltyAmount));
  for (const payment of collectedPayments) {
    const amount = Number(payment.amount) || 0;
    totalCollected += amount;
    if (Number.isFinite(payment.penaltyAmount)) penaltiesCollected += payment.penaltyAmount;
    if (Object.hasOwn(breakdownByMethod, payment.method)) breakdownByMethod[payment.method] += amount;
  }

  const billIds = bills.map((bill) => bill._id);
  const approvedByBill = new Map();
  if (billIds.length) {
    const linkedPayments = await Payment.find({ billing: { $in: billIds }, status: "approved" })
      .select("billing amount").lean();
    for (const payment of linkedPayments) {
      const key = String(payment.billing);
      approvedByBill.set(key, (approvedByBill.get(key) || 0) + (Number(payment.amount) || 0));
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

  const unitCounts = units.reduce((counts, unit) => {
    if (unit.status === "occupied") counts.occupied += 1;
    if (unit.status === "available") counts.vacant += 1;
    if (unit.status === "locked") counts.lockedReservations += 1;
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
    operations: {
      occupiedUnits: unitCounts.occupied,
      vacantUnits: unitCounts.vacant,
      activeTenants: activeTenantIds.length,
      lockedReservations: unitCounts.lockedReservations,
    },
  };
}

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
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
    ...METHODS.map((method) => ["payment_method", method, report.financial.breakdownByMethod[method]]),
    ["operations", "occupied_units", report.operations.occupiedUnits],
    ["operations", "vacant_units", report.operations.vacantUnits],
    ["operations", "active_tenants", report.operations.activeTenants],
    ["operations", "locked_reservations", report.operations.lockedReservations],
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

async function handleReport(req, res, asCsv) {
  try {
    const period = getPeriod(req.query);
    const report = await buildReport(period);
    if (asCsv) {
      res.set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="landlady-report-${report.period.from}-to-${report.period.to}.csv"`,
      });
      return res.status(200).send(reportCsv(report));
    }
    return res.status(200).json(report);
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("From date") || err.message.startsWith("To date"))) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[LANDLADY REPORT ERROR]", err);
    return res.status(500).json({ message: "Could not generate the report. Please try again." });
  }
}

router.get("/export.csv", authLandlady, (req, res) => handleReport(req, res, true));
router.get("/", authLandlady, (req, res) => handleReport(req, res, false));

module.exports = router;