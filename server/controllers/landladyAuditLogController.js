// server/controllers/landladyAuditLogController.js
// L-020 | Landlady views a searchable, time-stamped log of all tenant and
//         landlady activities (logins, payments, contract/unit updates).
//
//   GET /              Paginated log, newest first. Supports search + filters.
//   GET /actions       Distinct action values (for filter dropdowns).
//   GET /actors        Landlady/admin accounts (for the "who" filter).
//   GET /access-attempts  Login attempts (success + failure) for admins and tenants.
//
// Logs are READ-ONLY: no edit or delete endpoints exist.
//
// Query Params (GET /):
//   search      string  – free text matched against description, action, target, and tenant name
//   action      string  – exact action key (e.g. "payment.submitted", "tenant.login")
//   tenant      string  – tenant ObjectId
//   actor       string  – landlady/admin ObjectId (who performed the action)
//   from        YYYY-MM-DD (inclusive)
//   to          YYYY-MM-DD (inclusive)
//   page        number  (default 1)
//   limit       number  (default 25, max 100)

const mongoose   = require("mongoose");

const AuditLog             = require("../models/AuditLog");
const Tenant               = require("../models/Tenant");
const Landlady             = require("../models/Landlady");
const LandladyLoginAttempt = require("../models/LandladyLoginAttempt");
const TenantLoginAttempt   = require("../models/TenantLoginAttempt");

// ── Helpers ────────────────────────────────────────────────────────────────

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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

// ── GET /api/landlady/audit-log ────────────────────────────────────────────
// Returns paginated audit log entries (newest first).
exports.getLogs = async (req, res) => {
  try {
    const search   = typeof req.query.search   === "string" ? req.query.search.trim()   : "";
    const action   = typeof req.query.action   === "string" ? req.query.action.trim()   : "";
    // Accept both ?tenant= and ?tenantId= for backwards compatibility
    const tenantId = typeof req.query.tenant   === "string" ? req.query.tenant.trim()
                   : typeof req.query.tenantId === "string" ? req.query.tenantId.trim() : "";
    // ?actor= filters by the admin (landlady) who performed the action
    const actorId  = typeof req.query.actor    === "string" ? req.query.actor.trim() : "";
    // Accept both ?from= and ?dateFrom=
    const fromStr  = req.query.from     || req.query.dateFrom  || null;
    const toStr    = req.query.to       || req.query.dateTo    || null;

    const page  = Math.max(1, parseInt(req.query.page,  10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));

    if (search.length > 120 || action.length > 80) {
      return res.status(400).json({ message: "Search must be ≤120 characters and action ≤80 characters." });
    }
    if (tenantId && !mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ message: "Provide a valid tenant ID." });
    }
    if (actorId && !mongoose.isValidObjectId(actorId)) {
      return res.status(400).json({ message: "Provide a valid actor (admin) ID." });
    }
    if (tenantId && actorId) {
      return res.status(400).json({ message: "Filter by either tenant or admin, not both." });
    }

    const query = {};

    if (action) query.action = action;

    if (tenantId) {
      query["actor.type"] = "tenant";
      query["actor.id"]   = new mongoose.Types.ObjectId(tenantId);
    }

    if (actorId) {
      query["actor.type"] = "landlady";
      query["actor.id"]   = new mongoose.Types.ObjectId(actorId);
    }

    // Date range
    const from = fromStr ? parseDate(fromStr, "From date") : null;
    const to   = toStr   ? parseDate(toStr,   "To date")   : null;
    if (from && to && from > to) {
      return res.status(400).json({ message: "From date must be on or before to date." });
    }
    if (from || to) {
      const createdAt = {};
      if (from) createdAt.$gte = from;
      if (to) {
        const toExclusive = new Date(to);
        toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
        createdAt.$lt = toExclusive;
      }
      query.createdAt = createdAt;
    }

    // Free-text search
    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");
      const [matchingTenantIds, matchingActorIds] = await Promise.all([
        Tenant.find({
          $or: [{ firstName: expression }, { lastName: expression }, { email: expression }],
        }).distinct("_id"),
        Landlady.find({
          $or: [{ fullName: expression }, { email: expression }],
        }).distinct("_id"),
      ]);

      const searchConditions = [
        { action:      expression },
        { description: expression },
        { target:      expression },
      ];
      if (matchingTenantIds.length) {
        searchConditions.push({ "actor.type": "tenant", "actor.id": { $in: matchingTenantIds } });
      }
      if (matchingActorIds.length) {
        searchConditions.push({ "actor.type": "landlady", "actor.id": { $in: matchingActorIds } });
      }
      query.$and = [...(query.$and || []), { $or: searchConditions }];
    }

    const skip = (page - 1) * limit;
    const [total, logs] = await Promise.all([
      AuditLog.countDocuments(query),
      AuditLog.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);

    // Enrich with actor names
    const tenantIds   = logs.filter((l) => l.actor?.type === "tenant").map((l) => l.actor.id);
    const landladyIds = logs.filter((l) => l.actor?.type === "landlady").map((l) => l.actor.id);

    const [tenants, landladies] = await Promise.all([
      Tenant.find({ _id: { $in: tenantIds } }).select("firstName lastName email").lean(),
      Landlady.find({ _id: { $in: landladyIds } }).select("fullName email role").lean(),
    ]);

    const names = new Map();
    const roles = new Map();
    for (const t of tenants)   names.set(String(t._id), `${t.firstName} ${t.lastName}`.trim());
    for (const l of landladies) {
      names.set(String(l._id), l.fullName || "Landlady / Admin");
      roles.set(String(l._id), (l.role || "owner") === "owner" ? "Owner" : "Admin");
    }

    const serialized = logs.map((log) => ({
      id:          log._id,
      actor: {
        type: log.actor?.type,
        id:   log.actor?.id,
        name: names.get(String(log.actor?.id)) || (log.actor?.type === "landlady" ? "Landlady / Admin" : "Deleted account"),
        role: log.actor?.type === "tenant"
          ? "Tenant"
          : roles.get(String(log.actor?.id)) || "Admin",
      },
      action:      log.action,
      description: log.description,
      target:      log.target    || null,
      ipAddress:   log.ipAddress || null,
      createdAt:   log.createdAt,
    }));

    return res.status(200).json({
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      logs: serialized,
      // Also expose as "pagination" for UIs that expect that shape
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("From date") || err.message.startsWith("To date"))) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[AUDIT LOG LIST ERROR]", err);
    return res.status(500).json({ message: "Could not load the audit log." });
  }
};

// ── GET /api/landlady/audit-log/actions ────────────────────────────────────
// Returns the distinct list of action keys recorded so far.
// Used to populate the "Filter by action" dropdown in the UI.
exports.getActions = async (req, res) => {
  try {
    const actions = await AuditLog.distinct("action");
    return res.status(200).json({ actions: actions.sort() });
  } catch (err) {
    console.error("[AUDIT LOG ACTIONS ERROR]", err);
    return res.status(500).json({ message: "Could not load action list." });
  }
};

// ── GET /api/landlady/audit-log/actors ─────────────────────────────────────
// Admin accounts that can appear as actors, for the "who" filter dropdown.
exports.getActors = async (req, res) => {
  try {
    const landladies = await Landlady.find({})
      .select("fullName email accountStatus")
      .sort({ fullName: 1 })
      .lean();

    return res.status(200).json({
      actors: landladies.map((l) => ({
        id: l._id,
        name: l.fullName || l.email,
        email: l.email,
        status: l.accountStatus,
      })),
    });
  } catch (err) {
    console.error("[AUDIT LOG ACTORS ERROR]", err);
    return res.status(500).json({ message: "Could not load admin list." });
  }
};

// ── GET /api/landlady/audit-log/access-attempts ────────────────────────────
// Merged admin + tenant login attempts, newest first.
// Query Params: result=success|failed, page, limit
exports.getAccessAttempts = async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page,  10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const result = typeof req.query.result === "string" ? req.query.result.trim() : "";

    const filter = {};
    if (result === "success") filter.isSuccessful = true;
    if (result === "failed")  filter.isSuccessful = false;

    // Take the newest page*limit from each collection, merge, then slice.
    const fetchLimit = page * limit;
    const [landladyAttempts, tenantAttempts, landladyTotal, tenantTotal] = await Promise.all([
      LandladyLoginAttempt.find(filter).sort({ attemptedAt: -1, _id: -1 }).limit(fetchLimit).lean(),
      TenantLoginAttempt.find(filter).sort({ attemptedAt: -1, _id: -1 }).limit(fetchLimit).lean(),
      LandladyLoginAttempt.countDocuments(filter),
      TenantLoginAttempt.countDocuments(filter),
    ]);

    const merged = [
      ...landladyAttempts.map((a) => ({ ...a, actorType: "landlady" })),
      ...tenantAttempts.map((a) => ({ ...a, actorType: "tenant" })),
    ].sort((a, b) => new Date(b.attemptedAt) - new Date(a.attemptedAt));

    const pageItems = merged.slice((page - 1) * limit, page * limit);

    const landladyIds = pageItems.filter((a) => a.actorType === "landlady" && a.landladyId).map((a) => a.landladyId);
    const tenantIds   = pageItems.filter((a) => a.actorType === "tenant" && a.tenantId).map((a) => a.tenantId);

    const [landladies, tenants] = await Promise.all([
      Landlady.find({ _id: { $in: landladyIds } }).select("fullName email").lean(),
      Tenant.find({ _id: { $in: tenantIds } }).select("firstName lastName email").lean(),
    ]);

    const names = new Map();
    for (const l of landladies) names.set(String(l._id), l.fullName || l.email);
    for (const t of tenants)     names.set(String(t._id), `${t.firstName} ${t.lastName}`.trim());

    const attempts = pageItems.map((a) => {
      const actorId = a.actorType === "landlady" ? a.landladyId : a.tenantId;
      return {
        id:             a._id,
        actorType:      a.actorType,
        actor: {
          id:   actorId || null,
          name: actorId
            ? names.get(String(actorId)) || "Deleted account"
            : "Unknown account",
        },
        identifierUsed: a.identifierUsed || null,
        isSuccessful:   a.isSuccessful,
        failureReason:  a.failureReason || null,
        ipAddress:      a.ipAddress || null,
        attemptedAt:    a.attemptedAt,
      };
    });

    const total = landladyTotal + tenantTotal;
    return res.status(200).json({
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      attempts,
    });
  } catch (err) {
    console.error("[ACCESS ATTEMPTS ERROR]", err);
    return res.status(500).json({ message: "Could not load access attempts." });
  }
};
