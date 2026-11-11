const express = require("express");
const Billing = require("../models/Billing");
const Lease = require("../models/Lease");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const authLandlady = require("../middleware/authLandlady");

const router = express.Router();
const ALLOWED_STATUSES = new Set(["all", "paid", "unpaid", "overdue", "cut-off", "no-bill"]);

function getBillingStatus(bill, todayUtc) {
  if (!bill) return "no-bill";
  if (bill.status === "paid") return "paid";

  const cutoffDateUtc = bill.cutOffDate
    ? Date.UTC(
        bill.cutOffDate.getUTCFullYear(),
        bill.cutOffDate.getUTCMonth(),
        bill.cutOffDate.getUTCDate()
      )
    : null;
  if (cutoffDateUtc !== null && cutoffDateUtc <= todayUtc) return "cut-off";

  const dueDateUtc = Date.UTC(
    bill.dueDate.getUTCFullYear(),
    bill.dueDate.getUTCMonth(),
    bill.dueDate.getUTCDate()
  );
  if (bill.status === "overdue" || dueDateUtc < todayUtc) return "overdue";
  return "unpaid";
}

router.get("/", authLandlady, async (req, res) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const statusFilter = typeof req.query.status === "string" ? req.query.status : "all";

    if (search.length > 120) {
      return res.status(400).json({ message: "Search text must be 120 characters or fewer." });
    }
    if (!ALLOWED_STATUSES.has(statusFilter)) {
      return res.status(400).json({ message: "Choose a valid tenant billing status." });
    }

    const tenants = await Tenant.find({})
      .select("firstName lastName email isActive")
      .sort({ lastName: 1, firstName: 1 })
      .lean();

    if (tenants.length === 0) {
      return res.status(200).json({ tenants: [] });
    }

    const tenantIds = tenants.map((tenant) => tenant._id);
    const [units, leases, bills] = await Promise.all([
      Unit.find({ currentTenant: { $in: tenantIds } })
        .select("unitNumber roomType currentTenant")
        .lean(),
      Lease.find({ tenant: { $in: tenantIds }, status: { $in: ["active", "pending"] } })
        .populate("unit", "unitNumber roomType")
        .sort({ startDate: -1 })
        .lean(),
      Billing.find({ tenant: { $in: tenantIds } })
        .select("tenant billingMonth dueDate cutOffDate status rentAmount utilityCharges")
        .sort({ billingMonth: -1, dueDate: -1 })
        .lean(),
    ]);

    const unitByTenant = new Map();
    for (const unit of units) {
      unitByTenant.set(String(unit.currentTenant), unit);
    }

    const leaseByTenant = new Map();
    for (const lease of leases) {
      const tenantId = String(lease.tenant);
      if (!leaseByTenant.has(tenantId)) leaseByTenant.set(tenantId, lease);
    }

    const latestBillByTenant = new Map();
    for (const bill of bills) {
      const tenantId = String(bill.tenant);
      if (!latestBillByTenant.has(tenantId)) latestBillByTenant.set(tenantId, bill);
    }

    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const result = tenants.map((tenant) => {
      const tenantId = String(tenant._id);
      const lease = leaseByTenant.get(tenantId);
      const unit = unitByTenant.get(tenantId) || lease?.unit || null;
      const bill = latestBillByTenant.get(tenantId) || null;

      return {
        id: tenant._id,
        name: `${tenant.firstName} ${tenant.lastName}`.trim(),
        email: tenant.email,
        isActive: tenant.isActive !== false,
        unit: unit ? { unitNumber: unit.unitNumber, roomType: unit.roomType } : null,
        billStatus: getBillingStatus(bill, todayUtc),
        dueDate: bill?.dueDate || null,
        amountDue: bill
          ? bill.rentAmount + (bill.utilityCharges || []).reduce((total, charge) => total + (charge.amount || 0), 0)
          : null,
      };
    }).filter((tenant) => {
      if (statusFilter !== "all" && tenant.billStatus !== statusFilter) return false;
      if (!search) return true;
      const searchable = [tenant.name, tenant.email, tenant.unit?.unitNumber]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return searchable.includes(search);
    });

    return res.status(200).json({ tenants: result });
  } catch (err) {
    console.error("[LANDLADY TENANT OVERVIEW ERROR]", err);
    return res.status(500).json({ message: "Could not load tenant statuses. Please try again." });
  }
});

module.exports = router;
module.exports.getBillingStatus = getBillingStatus;