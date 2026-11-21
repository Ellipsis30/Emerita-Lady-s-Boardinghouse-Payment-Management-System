const axios = require("axios");
const jwt = require("jsonwebtoken");
const { isEnabled } = require("../config/featureFlags");

// Google Calendar Event Color IDs:
// '10' = Basil (Green)   -> Paid
// '11' = Flamingo (Red)  -> Overdue
// '5'  = Banana (Yellow) -> Unpaid
const STATUS_COLORS = {
  paid: "10",
  overdue: "11",
  unpaid: "5",
};

// In-memory token cache to prevent requesting a new token for each event
let cachedAccessToken = null;
let tokenExpiresAt = 0;

/**
 * Checks whether Google Service Account credentials are fully configured in .env.
 */
function isConfigured() {
  const has = (value) => Boolean(value && value.trim() !== "");
  return (
    has(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL) &&
    has(process.env.GOOGLE_PRIVATE_KEY) &&
    has(process.env.GOOGLE_CALENDAR_ID)
  );
}

/**
 * Obtains an OAuth2 access token from Google using Service Account JWT bearer assertion.
 */
async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);

  // Return cached token if still valid (with 60-second buffer)
  if (cachedAccessToken && now < tokenExpiresAt - 60) {
    return cachedAccessToken;
  }

  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  let privateKey = process.env.GOOGLE_PRIVATE_KEY || "";
  // Unescape literal newlines in .env
  privateKey = privateKey.replace(/\\n/g, "\n");

  const payload = {
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/calendar",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };

  const signedJwt = jwt.sign(payload, privateKey, { algorithm: "RS256" });

  const tokenResponse = await axios.post(
    "https://oauth2.googleapis.com/token",
    new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: signedJwt,
    }).toString(),
    {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      timeout: 10000,
    }
  );

  const { access_token, expires_in } = tokenResponse.data;
  cachedAccessToken = access_token;
  tokenExpiresAt = now + (expires_in || 3600);

  return access_token;
}

/**
 * Formats a Date object to YYYY-MM-DD.
 */
function formatDate(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Invalid date supplied to Google Calendar sync.");
  }
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Adds 1 day to a Date and returns YYYY-MM-DD (Google Calendar all-day end date is exclusive).
 */
function formatNextDay(date) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + 1);
  return formatDate(d);
}

/**
 * Synchronizes a single bill with Google Calendar via direct REST API.
 * Updates an existing event if bill.googleCalendarEventId exists, or inserts a new one.
 */
async function syncBillEvent(bill) {
  if (!isEnabled("google_calendar")) {
    throw new Error("Google Calendar is disabled by the administrator via technical settings.");
  }

  const token = await getAccessToken();
  const calendarId = encodeURIComponent(process.env.GOOGLE_CALENDAR_ID.trim());

  const tenant = bill.tenant || {};
  const tenantName = [tenant.firstName, tenant.lastName].filter(Boolean).join(" ") || "Tenant";
  const totalAmount =
    (bill.rentAmount || 0) +
    (bill.utilityCharges || []).reduce((sum, c) => sum + (c.amount || 0), 0) +
    (bill.applianceFees || []).reduce((sum, a) => sum + (a.amount || 0), 0);

  const formattedAmount = Number(totalAmount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const status = (bill.status || "unpaid").toLowerCase();
  const statusTag = status === "paid" ? "PAID" : status === "overdue" ? "OVERDUE" : "UNPAID";

  const eventPayload = {
    summary: `[${statusTag}] ${tenantName} - Rent Due (₱${formattedAmount})`,
    description: [
      `Emerita Boardinghouse Payment Management System`,
      `Tenant: ${tenantName} (${tenant.email || "No email"})`,
      `Billing Month: ${bill.billingMonth ? new Date(bill.billingMonth).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" }) : "Current Month"}`,
      `Total Due: ₱${formattedAmount}`,
      `Current Status: ${statusTag}`,
      `Cut-off Date: ${bill.cutOffDate ? formatDate(bill.cutOffDate) : "None"}`,
    ].join("\n"),
    location: "Emerita Boardinghouse, Malaybalay City",
    colorId: STATUS_COLORS[status] || STATUS_COLORS.unpaid,
    start: {
      date: formatDate(bill.dueDate),
    },
    end: {
      date: formatNextDay(bill.dueDate),
    },
    transparency: "transparent",
  };

  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  // If already synced, attempt to PATCH existing event
  if (bill.googleCalendarEventId) {
    try {
      const patchUrl = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(bill.googleCalendarEventId)}`;
      const res = await axios.patch(patchUrl, eventPayload, { headers, timeout: 10000 });
      return { eventId: res.data.id, action: "updated" };
    } catch (err) {
      // Expired cached token: drop it so the next call fetches a fresh one.
      if (err.response && err.response.status === 401) {
        cachedAccessToken = null;
        tokenExpiresAt = 0;
      }
      // If event was not found on Google Calendar, fall through to create a new one
      if (err.response && err.response.status !== 404) {
        throw new Error(err.response.data?.error?.message || err.message);
      }
    }
  }

  // Create new event
  const postUrl = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;
  try {
    const res = await axios.post(postUrl, eventPayload, { headers, timeout: 10000 });
    return { eventId: res.data.id, action: "created" };
  } catch (err) {
    if (err.response && [403, 404].includes(err.response.status)) {
      throw new Error(
        `Google Calendar "${process.env.GOOGLE_CALENDAR_ID}" is not shared with the service account. ` +
        `In Google Calendar settings, share it with ${process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL} ` +
        `(permission: "Make changes to events"), then sync again.`
      );
    }
    throw err;
  }
}

// Fire-and-forget resync after a bill changes, so the calendar shows the new
// status without the landlady pressing Sync again.
async function syncBillQuietly(billingId) {
  if (!isConfigured() || !isEnabled("google_calendar")) return;
  try {
    const Billing = require("../models/Billing");
    require("../models/Tenant");
    const bill = await Billing.findById(billingId).populate("tenant", "firstName lastName email");
    if (!bill) return;
    const result = await syncBillEvent(bill);
    if (bill.googleCalendarEventId !== result.eventId) {
      bill.googleCalendarEventId = result.eventId;
      await bill.save();
    }
  } catch (err) {
    console.error("[GOOGLE CALENDAR AUTO SYNC ERROR]", err.message);
  }
}

// Called after runtime credentials change so the next sync fetches a fresh token.
function resetTokenCache() {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
}

module.exports = {
  isConfigured,
  syncBillEvent,
  syncBillQuietly,
  resetTokenCache,
};
