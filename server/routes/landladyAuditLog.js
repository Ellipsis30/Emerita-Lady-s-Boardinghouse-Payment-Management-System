const express = require("express");
const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");
const Landlady = require("../models/Landlady");
const Tenant = require("../models/Tenant");
const authLandlady = require("../middleware/authLandlady");

const router = express.Router();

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

router.get("/", authLandlady, async (req, res) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const action = typeof req.query.action === "string" ? req.query.action.trim() : "";
    const tenantId = typeof req.query.tenant === "string" ? req.query.tenant.trim() : "";
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);

    if (search.length > 120 || action.length > 80) {
      return res.status(400).json({ message: "Search must be 120 characters and action 80 characters or fewer." });
    }
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ message: "Page must be positive and limit must be between 1 and 100." });
    }
    if (tenantId && !mongoose.isValidObjectId(tenantId)) {
      return res.status(400).json({ message: "Provide a valid tenant ID." });
    }

    const query = {};
    if (action) query.action = action;
    if (tenantId) {
      query["actor.type"] = "tenant";
      query["actor.id"] = tenantId;
    }

    const from = req.query.from === undefined ? null : parseDate(req.query.from, "From date");
    const to = req.query.to === undefined ? null : parseDate(req.query.to, "To date");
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

    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");
      const matchingTenantIds = await Tenant.find({
        $or: [{ firstName: expression }, { lastName: expression }, { email: expression }],
      }).distinct("_id");
      const searchConditions = [
        { action: expression },
        { description: expression },
        { target: expression },
      ];
      if (matchingTenantIds.length) {
        searchConditions.push({ "actor.type": "tenant", "actor.id": { $in: matchingTenantIds } });
      }
      query.$and = [...(query.$and || []), { $or: searchConditions }];
    }

    const skip = (page - 1) * limit;
    const [total, logs] = await Promise.all([
      AuditLog.countDocuments(query),
      AuditLog.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);

    const tenantIds = logs.filter((log) => log.actor.type === "tenant").map((log) => log.actor.id);
    const landladyIds = logs.filter((log) => log.actor.type === "landlady").map((log) => log.actor.id);
    const [tenants, landladies] = await Promise.all([
      Tenant.find({ _id: { $in: tenantIds } }).select("firstName lastName email").lean(),
      Landlady.find({ _id: { $in: landladyIds } }).select("fullName email").lean(),
    ]);
    const names = new Map();
    for (const tenant of tenants) {
      names.set(String(tenant._id), `${tenant.firstName} ${tenant.lastName}`.trim());
    }
    for (const landlady of landladies) names.set(String(landlady._id), landlady.fullName);

    return res.status(200).json({
      logs: logs.map((log) => ({
        id: log._id,
        actor: {
          type: log.actor.type,
          id: log.actor.id,
          name: names.get(String(log.actor.id)) || "Deleted account",
        },
        action: log.action,
        description: log.description,
        target: log.target,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt,
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    if (err instanceof Error && (err.message.startsWith("From date") || err.message.startsWith("To date"))) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[LANDLADY AUDIT LOG ERROR]", err);
    return res.status(500).json({ message: "Could not load the activity log. Please try again." });
  }
});

module.exports = router;