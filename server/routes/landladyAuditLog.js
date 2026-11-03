// server/routes/landladyAuditLog.js
// L-020 | Landlady views a searchable, time-stamped log of all tenant and
//         landlady activities (logins, payments, contract/unit updates).
//
// Mounted at: /api/landlady/audit-log
//
//   GET /          Paginated log, newest first. Supports search + filters.
//   GET /actions   Distinct action values (for filter dropdowns).
//
// Logs are READ-ONLY: no edit or delete endpoints exist.
//
// Query Params (GET /):
//   search      string  – free text matched against description and target
//   action      string  – exact action key (e.g. "tenant_login", "payment_approved")
//   actorType   string  – "tenant" | "landlady"
//   tenantId    ObjectId
//   dateFrom    ISO date (inclusive)
//   dateTo      ISO date (inclusive, extended to 23:59:59)
//   page        number  (default 1)
//   limit       number  (default 20, max 100)

const express   = require("express");
const mongoose  = require("mongoose");
const router    = express.Router();

const AuditLog    = require("../models/AuditLog");
const Tenant      = require("../models/Tenant");
const authLandlady = require("../middleware/authLandlady");

// All endpoints require landlady authentication
router.use(authLandlady);

// ── Helpers ────────────────────────────────────────────────────────────────────
function parsePositiveInt(value, fallback, max) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return max ? Math.min(n, max) : n;
}

// ── GET /api/landlady/audit-log ────────────────────────────────────────────────
// Returns paginated audit log entries (newest first).
router.get("/", async (req, res) => {
  try {
    const {
      search,
      action,
      actorType,
      tenantId,
      dateFrom,
      dateTo,
    } = req.query;

    const page  = parsePositiveInt(req.query.page,  1);
    const limit = parsePositiveInt(req.query.limit, 20, 100);

    const filter = {};

    // ── Actor type filter ──────────────────────────────────────────────────────
    if (actorType && ["tenant", "landlady"].includes(actorType)) {
      filter["actor.type"] = actorType;
    }

    // ── Tenant id filter ───────────────────────────────────────────────────────
    if (tenantId) {
      if (!mongoose.isValidObjectId(tenantId)) {
        return res.status(400).json({ message: "Invalid tenantId." });
      }
      filter["actor.id"] = new mongoose.Types.ObjectId(tenantId);
    }

    // ── Action filter ──────────────────────────────────────────────────────────
    if (action && typeof action === "string" && action.trim()) {
      filter.action = action.trim();
    }

    // ── Date range filter ──────────────────────────────────────────────────────
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) {
        const from = new Date(dateFrom);
        if (isNaN(from.getTime())) {
          return res.status(400).json({ message: "dateFrom is not a valid date." });
        }
        filter.createdAt.$gte = from;
      }
      if (dateTo) {
        const to = new Date(dateTo);
        if (isNaN(to.getTime())) {
          return res.status(400).json({ message: "dateTo is not a valid date." });
        }
        // Extend to end of the day (23:59:59.999)
        to.setUTCHours(23, 59, 59, 999);
        filter.createdAt.$lte = to;
      }
    }

    // ── Free-text search on description + target ───────────────────────────────
    if (search && typeof search === "string" && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { description: { $regex: escaped, $options: "i" } },
        { target:      { $regex: escaped, $options: "i" } },
        { action:      { $regex: escaped, $options: "i" } },
      ];
    }

    // ── Query ──────────────────────────────────────────────────────────────────
    const [total, logs] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    // ── Enrich with tenant names where actor.type === "tenant" ─────────────────
    const tenantIds = [
      ...new Set(
        logs
          .filter((l) => l.actor && l.actor.type === "tenant" && l.actor.id)
          .map((l) => String(l.actor.id))
      ),
    ];

    const tenantMap = new Map();
    if (tenantIds.length > 0) {
      const tenants = await Tenant.find({ _id: { $in: tenantIds } })
        .select("firstName lastName email")
        .lean();
      for (const t of tenants) {
        tenantMap.set(String(t._id), {
          name: `${t.firstName || ""} ${t.lastName || ""}`.trim(),
          email: t.email,
        });
      }
    }

    const serialized = logs.map((log) => {
      const actorInfo = log.actor
        ? {
            type: log.actor.type,
            id:   log.actor.id,
            ...(log.actor.type === "tenant"
              ? (tenantMap.get(String(log.actor.id)) || { name: "Unknown Tenant", email: null })
              : { name: "Landlady / Admin" }),
          }
        : null;

      return {
        id:          log._id,
        actor:       actorInfo,
        action:      log.action,
        description: log.description,
        target:      log.target  || null,
        ipAddress:   log.ipAddress || null,
        createdAt:   log.createdAt,
      };
    });

    return res.status(200).json({
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      logs: serialized,
    });
  } catch (err) {
    console.error("[AUDIT LOG LIST ERROR]", err);
    return res.status(500).json({ message: "Could not load the audit log." });
  }
});

// ── GET /api/landlady/audit-log/actions ────────────────────────────────────────
// Returns the distinct list of action keys recorded so far.
// Used to populate the "Filter by action" dropdown in the UI.
router.get("/actions", async (req, res) => {
  try {
    const actions = await AuditLog.distinct("action");
    return res.status(200).json({ actions: actions.sort() });
  } catch (err) {
    console.error("[AUDIT LOG ACTIONS ERROR]", err);
    return res.status(500).json({ message: "Could not load action list." });
  }
});

module.exports = router;

