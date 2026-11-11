// server/routes/landladyReminders.js
// L-016 | Landlady sends payment reminders to tenants with unpaid bills.
//
// Mounted at: /api/landlady/reminders
//
//   GET   /unpaid              Tenants who currently have an unpaid bill (+ cooldown status)
//   POST  /send/:tenantId      Send a reminder to ONE tenant
//   POST  /send-all            Send a reminder to ALL tenants with an unpaid bill
//   GET   /history             Landlady's sent-reminder history
//
// Each successful reminder is:
//   1. emailed through utils/sendEmail.js
//   2. saved as a Notification (type "reminder") so it shows in the tenant's
//      notification log (T-011) AND in the landlady's sent history (sentBy set)
//
// A tenant cannot be reminded again until the cooldown has passed
// (default 12 hours, override with REMINDER_COOLDOWN_HOURS in .env).

const express = require("express");
const mongoose = require("mongoose");
const Billing = require("../models/Billing");
const Tenant = require("../models/Tenant");
const Notification = require("../models/Notification");
const authLandlady = require("../middleware/authLandlady");
const sendEmail = require("../utils/sendEmail");

const router = express.Router();

const parsedCooldown = Number(process.env.REMINDER_COOLDOWN_HOURS);
const COOLDOWN_HOURS = parsedCooldown > 0 ? parsedCooldown : 12;
const COOLDOWN_MS = COOLDOWN_HOURS * 60 * 60 * 1000;
const MAX_NOTE_LENGTH = 300;
const UNPAID_STATUSES = ["unpaid", "overdue"];
const TENANT_FIELDS = "firstName lastName email";

// Tenants currently being emailed (blocks double-clicks / overlapping requests).
const inFlight = new Set();

// ── Helpers ──────────────────────────────────────────────────────────────────
function escapeHtml(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, (ch) => map[ch]);
}

function formatPeso(amount) {
  return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(date) {
  return new Date(date).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Manila",
  });
}

function formatMonth(date) {
  return new Date(date).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "long",
    timeZone: "Asia/Manila",
  });
}

function fullName(tenant) {
  return `${tenant.firstName || ""} ${tenant.lastName || ""}`.trim();
}

// Base charges only (rent + utilities + appliance fees). Late penalties are not included.
function billTotal(bill) {
  const sum = (items) => (items || []).reduce((total, item) => total + (item.amount || 0), 0);
  return (bill.rentAmount || 0) + sum(bill.utilityCharges) + sum(bill.applianceFees);
}

// bills must be sorted by dueDate ascending.
function summarize(bills, now) {
  return {
    count: bills.length,
    total: bills.reduce((total, bill) => total + billTotal(bill), 0),
    earliestDue: bills[0].dueDate,
    overdue: bills.some((bill) => bill.status === "overdue" || new Date(bill.dueDate) < now),
  };
}

function readNote(body) {
  const raw = body ? body.note : undefined;
  if (raw === undefined || raw === null || raw === "") return { note: "" };
  if (typeof raw !== "string") return { error: "Note must be text." };
  const note = raw.trim();
  if (note.length > MAX_NOTE_LENGTH) {
    return { error: `Note must be ${MAX_NOTE_LENGTH} characters or fewer.` };
  }
  return { note };
}

function buildContent(tenant, bills, note, now) {
  const summary = summarize(bills, now);
  const firstName = tenant.firstName || "Tenant";
  const billWord = summary.count === 1 ? "bill" : "bills";
  const title = summary.overdue ? "Overdue payment reminder" : "Payment reminder";

  let message =
    `Hi ${firstName}, this is a reminder that you have ${summary.count} unpaid ${billWord} ` +
    `totaling ${formatPeso(summary.total)} (before any late penalties). ` +
    `The earliest due date is ${formatDate(summary.earliestDue)}` +
    `${summary.overdue ? " and it is already past due" : ""}. ` +
    `Please settle your payment as soon as possible.`;
  if (note) message += ` Note from your landlady: ${note}`;

  const rows = bills
    .map(
      (bill) =>
        `<tr>
          <td style="padding:6px 12px;border-bottom:1px solid #eee">${escapeHtml(formatMonth(bill.billingMonth))}</td>
          <td style="padding:6px 12px;border-bottom:1px solid #eee">${escapeHtml(formatDate(bill.dueDate))}</td>
          <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right">${escapeHtml(formatPeso(billTotal(bill)))}</td>
        </tr>`
    )
    .join("");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#222">
      <h2 style="color:#1e1b4b">${escapeHtml(title)}</h2>
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>This is a friendly reminder that you have ${summary.count} unpaid ${billWord}:</p>
      <table style="border-collapse:collapse;width:100%;font-size:14px">
        <thead>
          <tr style="background:#f4f4f8;text-align:left">
            <th style="padding:6px 12px">Billing month</th>
            <th style="padding:6px 12px">Due date</th>
            <th style="padding:6px 12px;text-align:right">Amount</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p><strong>Total: ${escapeHtml(formatPeso(summary.total))}</strong></p>
      ${note ? `<p>Message from your landlady: ${escapeHtml(note)}</p>` : ""}
      <p style="font-size:12px;color:#666">Late penalties, if any, are not included in this total. Please log in to your tenant dashboard for the full breakdown.</p>
      <p>— Emerita Boardinghouse</p>
    </div>`;

  return { title, message, html, subject: `Emerita Boardinghouse – ${title}` };
}

// Map<tenantId, Bill[]> of unpaid/overdue bills, each list sorted by due date.
async function loadUnpaidBills() {
  const bills = await Billing.find({ status: { $in: UNPAID_STATUSES } })
    .select("tenant billingMonth dueDate status rentAmount utilityCharges applianceFees")
    .sort({ dueDate: 1 })
    .lean();

  const byTenant = new Map();
  for (const bill of bills) {
    const key = String(bill.tenant);
    if (!byTenant.has(key)) byTenant.set(key, []);
    byTenant.get(key).push(bill);
  }
  return byTenant;
}

// Map<tenantId, Date> of the latest landlady-sent reminder per tenant.
async function loadLastReminders(tenantIds) {
  if (tenantIds.length === 0) return new Map();
  const rows = await Notification.aggregate([
    {
      $match: {
        tenant: { $in: tenantIds.map((id) => new mongoose.Types.ObjectId(String(id))) },
        type: "reminder",
        sentBy: { $ne: null },
      },
    },
    { $group: { _id: "$tenant", last: { $max: "$createdAt" } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.last]));
}

function cooldownInfo(lastReminderAt, now) {
  if (!lastReminderAt) return { canRemind: true, nextAllowedAt: null };
  const nextAllowedAt = new Date(new Date(lastReminderAt).getTime() + COOLDOWN_MS);
  return { canRemind: nextAllowedAt <= now, nextAllowedAt: nextAllowedAt > now ? nextAllowedAt : null };
}

// Sends one reminder and returns a result object (never throws).
async function sendReminder({ tenant, bills, landladyId, note, lastReminderAt, now }) {
  const tenantKey = String(tenant._id);
  const base = { tenantId: tenant._id, name: fullName(tenant) };

  if (!tenant.email) return { ...base, status: "skipped", reason: "no_email" };
  if (!bills || bills.length === 0) return { ...base, status: "skipped", reason: "no_unpaid_bill" };

  const { canRemind, nextAllowedAt } = cooldownInfo(lastReminderAt, now);
  if (!canRemind) return { ...base, status: "skipped", reason: "cooldown", nextAllowedAt };

  if (inFlight.has(tenantKey)) return { ...base, status: "skipped", reason: "in_progress" };
  inFlight.add(tenantKey);

  try {
    const content = buildContent(tenant, bills, note, now);

    try {
      await sendEmail({ to: tenant.email, subject: content.subject, html: content.html });
    } catch (err) {
      console.error("[LANDLADY REMINDER EMAIL ERROR]", tenantKey, err.message);
      return { ...base, status: "failed", reason: "email_failed" };
    }

    try {
      const notification = await Notification.create({
        tenant: tenant._id,
        type: "reminder",
        title: content.title,
        message: content.message,
        sentBy: landladyId,
        billings: bills.map((bill) => bill._id),
      });
      return { ...base, status: "sent", notificationId: notification._id, sentAt: notification.createdAt };
    } catch (err) {
      console.error("[LANDLADY REMINDER SAVE ERROR]", tenantKey, err);
      return {
        ...base,
        status: "sent",
        warning: "Email was sent but the reminder could not be saved to the log.",
      };
    }
  } finally {
    inFlight.delete(tenantKey);
  }
}

const REASON_MESSAGES = {
  no_email: "This tenant has no email address on file.",
  no_unpaid_bill: "This tenant has no unpaid bill.",
  cooldown: `A reminder was already sent to this tenant in the last ${COOLDOWN_HOURS} hours.`,
  in_progress: "A reminder for this tenant is already being sent.",
  email_failed: "The email could not be sent. Please try again.",
};

const REASON_STATUS = {
  no_email: 400,
  no_unpaid_bill: 400,
  cooldown: 429,
  in_progress: 409,
  email_failed: 502,
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/reminders/unpaid
// Preview: who has an unpaid bill and who can be reminded right now.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/unpaid", authLandlady, async (req, res) => {
  try {
    const now = new Date();
    const billsByTenant = await loadUnpaidBills();
    const tenantIds = [...billsByTenant.keys()];

    const tenants = await Tenant.find({ _id: { $in: tenantIds }, isActive: { $ne: false } })
      .select(TENANT_FIELDS)
      .sort({ lastName: 1, firstName: 1 })
      .lean();

    const lastReminders = await loadLastReminders(tenants.map((tenant) => tenant._id));

    const result = tenants.map((tenant) => {
      const bills = billsByTenant.get(String(tenant._id));
      const summary = summarize(bills, now);
      const lastReminderAt = lastReminders.get(String(tenant._id)) || null;
      const { canRemind, nextAllowedAt } = cooldownInfo(lastReminderAt, now);

      return {
        id: tenant._id,
        name: fullName(tenant),
        email: tenant.email || null,
        unpaidBills: summary.count,
        totalDue: summary.total,
        earliestDueDate: summary.earliestDue,
        overdue: summary.overdue,
        lastReminderAt,
        canRemind: Boolean(tenant.email) && canRemind,
        nextAllowedAt,
      };
    });

    return res.status(200).json({ cooldownHours: COOLDOWN_HOURS, tenants: result });
  } catch (err) {
    console.error("[LANDLADY REMINDER UNPAID LIST ERROR]", err);
    return res.status(500).json({ message: "Could not load tenants with unpaid bills." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/landlady/reminders/send/:tenantId
// Body (optional): { note: "short personal message" }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/send/:tenantId", authLandlady, async (req, res) => {
  try {
    const { tenantId } = req.params;
    if (!mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ message: "Invalid tenant id." });
    }

    const { note, error } = readNote(req.body);
    if (error) return res.status(400).json({ message: error });

    const tenant = await Tenant.findById(tenantId).select(`${TENANT_FIELDS} isActive`).lean();
    if (!tenant) return res.status(404).json({ message: "Tenant not found." });
    if (tenant.isActive === false) {
      return res.status(409).json({ message: "This tenant is deactivated. Reactivate the record first." });
    }

    const now = new Date();
    const bills = await Billing.find({ tenant: tenantId, status: { $in: UNPAID_STATUSES } })
      .select("billingMonth dueDate status rentAmount utilityCharges applianceFees")
      .sort({ dueDate: 1 })
      .lean();
    const lastReminders = await loadLastReminders([tenantId]);

    const result = await sendReminder({
      tenant,
      bills,
      landladyId: req.landlady.id,
      note,
      lastReminderAt: lastReminders.get(String(tenantId)) || null,
      now,
    });

    if (result.status === "sent") {
      return res.status(201).json({ message: "Reminder sent.", result });
    }

    return res.status(REASON_STATUS[result.reason] || 400).json({
      message: REASON_MESSAGES[result.reason] || "Reminder was not sent.",
      result,
    });
  } catch (err) {
    console.error("[LANDLADY REMINDER SEND ERROR]", err);
    return res.status(500).json({ message: "Could not send the reminder. Please try again." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/landlady/reminders/send-all
// Sends to every active tenant with an unpaid bill, skipping tenants who are
// inside the cooldown or have no email. Sent one at a time to stay within
// Gmail's sending limits.
// Body (optional): { note }
// ─────────────────────────────────────────────────────────────────────────────
router.post("/send-all", authLandlady, async (req, res) => {
  try {
    const { note, error } = readNote(req.body);
    if (error) return res.status(400).json({ message: error });

    const now = new Date();
    const billsByTenant = await loadUnpaidBills();
    const tenants = await Tenant.find({
      _id: { $in: [...billsByTenant.keys()] },
      isActive: { $ne: false },
    })
      .select(TENANT_FIELDS)
      .sort({ lastName: 1, firstName: 1 })
      .lean();

    if (tenants.length === 0) {
      return res.status(200).json({
        message: "No tenants with unpaid bills.",
        cooldownHours: COOLDOWN_HOURS,
        summary: { total: 0, sent: 0, skipped: 0, failed: 0 },
        results: [],
      });
    }

    const lastReminders = await loadLastReminders(tenants.map((tenant) => tenant._id));

    const results = [];
    for (const tenant of tenants) {
      results.push(
        await sendReminder({
          tenant,
          bills: billsByTenant.get(String(tenant._id)),
          landladyId: req.landlady.id,
          note,
          lastReminderAt: lastReminders.get(String(tenant._id)) || null,
          now,
        })
      );
    }

    const count = (status) => results.filter((result) => result.status === status).length;
    const summary = {
      total: results.length,
      sent: count("sent"),
      skipped: count("skipped"),
      failed: count("failed"),
    };

    return res.status(200).json({
      message: `Sent ${summary.sent} reminder(s). ${summary.skipped} skipped, ${summary.failed} failed.`,
      cooldownHours: COOLDOWN_HOURS,
      summary,
      results,
    });
  } catch (err) {
    console.error("[LANDLADY REMINDER SEND-ALL ERROR]", err);
    return res.status(500).json({ message: "Could not send reminders. Please try again." });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/reminders/history?tenantId=&page=&limit=
// Reminders the landlady has sent (newest first).
// ─────────────────────────────────────────────────────────────────────────────
router.get("/history", authLandlady, async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

    const filter = { type: "reminder", sentBy: { $ne: null } };
    if (req.query.tenantId !== undefined) {
      if (!mongoose.isValidObjectId(req.query.tenantId)) {
        return res.status(400).json({ message: "Invalid tenant id." });
      }
      filter.tenant = req.query.tenantId;
    }

    const [total, rows] = await Promise.all([
      Notification.countDocuments(filter),
      Notification.find(filter)
        .populate("tenant", TENANT_FIELDS)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      total,
      page,
      limit,
      reminders: rows.map((row) => ({
        id: row._id,
        tenant: row.tenant
          ? { id: row.tenant._id, name: fullName(row.tenant), email: row.tenant.email }
          : null,
        title: row.title,
        message: row.message,
        billCount: (row.billings || []).length,
        readByTenant: row.isRead,
        sentAt: row.createdAt,
      })),
    });
  } catch (err) {
    console.error("[LANDLADY REMINDER HISTORY ERROR]", err);
    return res.status(500).json({ message: "Could not load reminder history." });
  }
});

module.exports = router;