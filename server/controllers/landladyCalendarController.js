// server/controllers/landladyCalendarController.js
const Billing = require("../models/Billing");
const { isEnabled } = require("../config/featureFlags");
const googleCalendar = require("../utils/googleCalendar");

exports.getCalendar = async (req, res) => {
  try {
    const now = new Date();
    const year = req.query.year === undefined ? now.getUTCFullYear() : Number(req.query.year);
    const month = req.query.month === undefined ? now.getUTCMonth() + 1 : Number(req.query.month);
    if (!Number.isInteger(year) || year < 1900 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
      return res.status(400).json({ message: "Provide a valid year and month (1-12)." });
    }

    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const bills = await Billing.find({ dueDate: { $gte: start, $lt: end } })
      .populate("tenant", "firstName lastName email")
      .sort({ dueDate: 1, _id: 1 })
      .lean();

    const dueDates = bills.map((bill) => {
      const dueDay = Date.UTC(
        bill.dueDate.getUTCFullYear(),
        bill.dueDate.getUTCMonth(),
        bill.dueDate.getUTCDate()
      );
      const status = bill.status === "paid"
        ? "paid"
        : dueDay < today || bill.status === "overdue"
          ? "overdue"
          : "unpaid";

      return {
        billingId: bill._id,
        tenant: bill.tenant,
        dueDate: bill.dueDate,
        billingMonth: bill.billingMonth,
        amountDue: bill.rentAmount + (bill.utilityCharges || []).reduce(
          (sum, charge) => sum + (charge.amount || 0),
          0
        ),
        status,
      };
    });

    const calendarId = (process.env.GOOGLE_CALENDAR_ID || "").trim();

    return res.status(200).json({
      year,
      month,
      dueDates,
      googleCalendarEnabled: isEnabled("google_calendar"),
      googleCalendarConfigured: googleCalendar.isConfigured(),
      // Expose the registered Calendar ID so the frontend can build the embed/open link.
      // Only expose when feature is enabled to avoid leaking config when disabled.
      googleCalendarId: isEnabled("google_calendar") ? calendarId : null,
    });
  } catch (err) {
    console.error("[LANDLADY CALENDAR ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// ── POST /api/landlady/calendar/sync-one ─────────────────────────────────────
// Direct REST API synchronization: Syncs a single bill directly to the
// registered Google Calendar ID via Service Account (no manual browser URL).
exports.syncOne = async (req, res) => {
  try {
    if (!isEnabled("google_calendar")) {
      return res.status(503).json({
        message: "Google Calendar service is currently disabled via technical kill switch.",
        disabled: true,
      });
    }

    const { billingId } = req.body;
    if (!billingId) {
      return res.status(400).json({ message: "billingId is required." });
    }

    const bill = await Billing.findById(billingId).populate("tenant", "firstName lastName email");
    if (!bill) {
      return res.status(404).json({ message: "Billing record not found." });
    }

    if (!googleCalendar.isConfigured()) {
      return res.status(200).json({
        success: true,
        mode: "pending_credentials",
        message: "Google Service Account credentials are not yet configured in .env (GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_CALENDAR_ID).",
      });
    }

    const result = await googleCalendar.syncBillEvent(bill);

    if (bill.googleCalendarEventId !== result.eventId) {
      bill.googleCalendarEventId = result.eventId;
      await bill.save();
    }

    const tenantName = bill.tenant
      ? `${bill.tenant.firstName} ${bill.tenant.lastName}`
      : "Tenant";

    return res.status(200).json({
      success: true,
      mode: "live",
      action: result.action,
      eventId: result.eventId,
      message: `Successfully ${result.action === "created" ? "added" : "updated"} "${tenantName}" rent event in Google Calendar.`,
    });
  } catch (err) {
    console.error("[GOOGLE CALENDAR SYNC ONE ERROR]", err);
    return res.status(500).json({ message: err.message || "Failed to sync bill to Google Calendar." });
  }
};

// ── POST /api/landlady/calendar/sync-all ─────────────────────────────────────
// Direct REST API synchronization: Syncs all tenant bills for the selected month
// to Google Calendar in real time.
exports.syncAll = async (req, res) => {
  try {
    if (!isEnabled("google_calendar")) {
      return res.status(503).json({
        message: "Google Calendar service is currently disabled via technical kill switch.",
        disabled: true,
      });
    }

    const { year, month } = req.body;
    const now = new Date();
    const targetYear = year !== undefined ? Number(year) : now.getUTCFullYear();
    const targetMonth = month !== undefined ? Number(month) : now.getUTCMonth() + 1;

    if (
      !Number.isInteger(targetYear) ||
      !Number.isInteger(targetMonth) ||
      targetMonth < 1 ||
      targetMonth > 12
    ) {
      return res.status(400).json({ message: "Provide a valid year and month (1-12)." });
    }

    const start = new Date(Date.UTC(targetYear, targetMonth - 1, 1));
    const end = new Date(Date.UTC(targetYear, targetMonth, 1));

    const bills = await Billing.find({ dueDate: { $gte: start, $lt: end } })
      .populate("tenant", "firstName lastName email");

    if (!bills.length) {
      return res.status(200).json({
        success: true,
        message: `No bills found for ${targetYear}-${String(targetMonth).padStart(2, "0")}. Nothing to sync.`,
        synced: 0,
      });
    }

    // If Service Account credentials are not yet added to .env, return clear status
    if (!googleCalendar.isConfigured()) {
      return res.status(200).json({
        success: true,
        mode: "pending_credentials",
        message: `Found ${bills.length} bills for this month. To enable live automated syncing to Google Calendar, add GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, and GOOGLE_CALENDAR_ID in server/.env.`,
        billsCount: bills.length,
      });
    }

    let createdCount = 0;
    let updatedCount = 0;
    const errors = [];

    for (const bill of bills) {
      try {
        const result = await googleCalendar.syncBillEvent(bill);
        if (result.action === "created") createdCount++;
        if (result.action === "updated") updatedCount++;

        if (bill.googleCalendarEventId !== result.eventId) {
          bill.googleCalendarEventId = result.eventId;
          await bill.save();
        }
      } catch (err) {
        errors.push({ billingId: bill._id, error: err.message });
      }
    }

    return res.status(200).json({
      success: true,
      mode: "live",
      message: `Successfully synchronized ${createdCount + updatedCount} bills to Google Calendar (${createdCount} created, ${updatedCount} updated).`,
      synced: createdCount + updatedCount,
      created: createdCount,
      updated: updatedCount,
      errors: errors.length ? errors : undefined,
    });
  } catch (err) {
    console.error("[GOOGLE CALENDAR SYNC ALL ERROR]", err);
    return res.status(500).json({ message: err.message || "Failed to sync bills to Google Calendar." });
  }
};
