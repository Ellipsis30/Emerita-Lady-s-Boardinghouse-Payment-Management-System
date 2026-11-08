const Billing = require("../models/Billing");
const { isEnabled } = require("../config/featureFlags");

exports.getBilling = async (req, res) => {
  try {
    const tenantId = req.tenant.id;

    // Get the tenant's current unpaid/overdue bill
    const bill = await Billing.findOne({
      tenant: tenantId,
      status: { $in: ["unpaid", "overdue"] },
    }).sort({ dueDate: -1 });

    if (!bill) {
      return res.status(404).json({ message: "No pending billing found." });
    }

    const now = new Date();
    const graceEndDate = new Date(bill.dueDate);
    graceEndDate.setDate(graceEndDate.getDate() + bill.gracePeriodDays);

    const isPastGrace = now > graceEndDate;
    const daysLate = isPastGrace
      ? Math.ceil((now - graceEndDate) / (1000 * 60 * 60 * 24))
      : 0;
    const penalty = daysLate * bill.penaltyPerDay;

    const utilitiesTotal = bill.utilityCharges.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const totalDue = bill.rentAmount + utilitiesTotal + penalty;

    return res.status(200).json({
      billingMonth: bill.billingMonth,
      rentAmount: bill.rentAmount,
      utilityCharges: bill.utilityCharges,
      utilitiesTotal,
      dueDate: bill.dueDate,
      gracePeriodDays: bill.gracePeriodDays,
      graceStatus: isPastGrace ? "past grace period" : "within grace period",
      daysLate,
      penaltyPerDay: bill.penaltyPerDay,
      penalty,
      cutOffDate: bill.cutOffDate,
      status: bill.status,
      totalDue,
    });
  } catch (err) {
    console.error("[TENANT BILLING VIEW ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};

exports.getGoogleSyncUrl = async (req, res) => {
  try {
    if (!isEnabled("google_calendar")) {
      return res.status(503).json({
        message: "Google Calendar service is currently disabled via technical kill switch.",
        disabled: true,
      });
    }

    const tenantId = req.tenant.id;
    const bill = await Billing.findOne({
      tenant: tenantId,
      status: { $in: ["unpaid", "overdue"] },
    }).sort({ dueDate: -1 });

    if (!bill) {
      return res.status(404).json({ message: "No pending billing statement found to sync." });
    }

    const utilitiesTotal = (bill.utilityCharges || []).reduce((sum, item) => sum + (item.amount || 0), 0);
    const applianceTotal = (bill.applianceFees || []).reduce((sum, item) => sum + (item.amount || 0), 0);
    const totalDue = (bill.rentAmount || 0) + utilitiesTotal + applianceTotal;
    const formattedAmount = Number(totalDue).toLocaleString("en-PH");

    const title = encodeURIComponent(`Boardinghouse Rent Due (₱${formattedAmount})`);
    const details = encodeURIComponent(
      `Rent Due Date for Emerita Boardinghouse.\nBilling Period: ${bill.billingMonth || "Current Cycle"}.\nTotal Due: ₱${formattedAmount}.\nStatus: ${(bill.status || "unpaid").toUpperCase()}.\nPlease pay on or before the due date to avoid late penalty charges.`
    );
    const location = encodeURIComponent("Emerita Boardinghouse, Malaybalay City");

    const d = new Date(bill.dueDate);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const startDateStr = `${yyyy}${mm}${dd}`;

    // End date is exclusive in Google Calendar all-day events (start + 1 day)
    const nextDay = new Date(d);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const nextYyyy = nextDay.getUTCFullYear();
    const nextMm = String(nextDay.getUTCMonth() + 1).padStart(2, "0");
    const nextDd = String(nextDay.getUTCDate()).padStart(2, "0");
    const endDateStr = `${nextYyyy}${nextMm}${nextDd}`;

    const googleCalendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&location=${location}&dates=${startDateStr}/${endDateStr}`;

    return res.json({
      success: true,
      googleCalendarUrl,
    });
  } catch (err) {
    console.error("[TENANT GOOGLE CALENDAR SYNC ERROR]", err);
    return res.status(500).json({ message: "Failed to generate Google Calendar link." });
  }
};
