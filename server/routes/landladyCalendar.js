const express = require("express");
const Billing = require("../models/Billing");
const authLandlady = require("../middleware/authLandlady");
const { isEnabled } = require("../config/featureFlags");
const googleCalendar = require("../utils/googleCalendar");

const router = express.Router();

router.get("/", authLandlady, async (req, res) => {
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

    return res.status(200).json({
      year,
      month,
      dueDates,
      googleCalendarEnabled: isEnabled("google_calendar"),
      googleCalendarConfigured: googleCalendar.isConfigured(),
    });
  } catch (err) {
    console.error("[LANDLADY CALENDAR ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
});

// ── GET /api/landlady/calendar/google-sync-url ──────────────────────────────
// Generates a direct Google Calendar web event URL for a bill so the landlady
// can add it to her Google Calendar with 1-click. Protected by kill switch.
router.get("/google-sync-url", authLandlady, async (req, res) => {
  try {
    if (!isEnabled("google_calendar")) {
      return res.status(503).json({
        message: "Google Calendar service is currently disabled via technical kill switch.",
        disabled: true,
      });
    }

    const { billingId } = req.query;
    if (!billingId) {
      return res.status(400).json({ message: "billingId query param is required." });
    }

    const bill = await Billing.findById(billingId).populate("tenant", "firstName lastName").lean();
    if (!bill) {
      return res.status(404).json({ message: "Billing record not found." });
    }

    const tenantName = bill.tenant ? `${bill.tenant.firstName} ${bill.tenant.lastName}` : "Tenant";
    const totalAmount = (bill.rentAmount || 0) + (bill.utilityCharges || []).reduce((sum, c) => sum + (c.amount || 0), 0);
    const formattedAmount = Number(totalAmount).toLocaleString("en-PH");
    const title = encodeURIComponent(`Rent Due: ${tenantName} (₱${formattedAmount})`);
    const details = encodeURIComponent(
      `Rent due date for ${tenantName}. Billing Month: ${bill.billingMonth || "Current"}. Total Due: ₱${formattedAmount}. Status: ${(bill.status || "unpaid").toUpperCase()}. Emerita Boardinghouse.`
    );
    const location = encodeURIComponent("Emerita Boardinghouse, Malaybalay City");

    const d = new Date(bill.dueDate);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const startDateStr = `${yyyy}${mm}${dd}`;

    // Google Calendar all-day event end date is exclusive (must be start date + 1 day)
    const nextDay = new Date(d);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const nextYyyy = nextDay.getUTCFullYear();
    const nextMm = String(nextDay.getUTCMonth() + 1).padStart(2, "0");
    const nextDd = String(nextDay.getUTCDate()).padStart(2, "0");
    const endDateStr = `${nextYyyy}${nextMm}${nextDd}`;

    // Standard Google Calendar web add link
    const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&location=${location}&dates=${startDateStr}/${endDateStr}`;

    return res.json({
      success: true,
      googleCalendarUrl,
    });
  } catch (err) {
    console.error("[GOOGLE CALENDAR SYNC ERROR]", err);
    return res.status(500).json({ message: "Failed to generate Google Calendar sync URL." });
  }
});

// ── POST /api/landlady/calendar/sync-all ─────────────────────────────────────
// Direct REST API synchronization: Syncs all tenant bills for the selected month
// to Google Calendar in real time.
router.post("/sync-all", authLandlady, async (req, res) => {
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
});

module.exports = router;
