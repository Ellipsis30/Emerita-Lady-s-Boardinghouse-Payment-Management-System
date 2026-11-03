const express = require("express");
const Billing = require("../models/Billing");
const authLandlady = require("../middleware/authLandlady");
const { isEnabled } = require("../config/featureFlags");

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
    const title = encodeURIComponent(`Rent Due: ${tenantName} (₱${bill.rentAmount})`);
    const details = encodeURIComponent(
      `Rent due date for ${tenantName}. Month: ${bill.billingMonth}. Status: ${bill.status.toUpperCase()}.`
    );

    const d = new Date(bill.dueDate);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const dateStr = `${yyyy}${mm}${dd}`;

    // Standard Google Calendar web add link
    const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&dates=${dateStr}/${dateStr}`;

    return res.json({
      success: true,
      googleCalendarUrl,
    });
  } catch (err) {
    console.error("[GOOGLE CALENDAR SYNC ERROR]", err);
    return res.status(500).json({ message: "Failed to generate Google Calendar sync URL." });
  }
});

module.exports = router;
