const Lease = require("../models/Lease");
const Unit = require("../models/Unit");
const Tenant = require("../models/Tenant");
const { leasePdf, exportFilename } = require("../utils/pdfDocuments");

// Builds the lease payload shared by the JSON view and the PDF export.
async function buildLeasePayload(tenantId) {
  const tenant = await Tenant.findById(tenantId).select("firstName lastName").lean();
  const tenantName = tenant ? `${tenant.firstName} ${tenant.lastName}`.trim() : "Tenant";

  // Find active or pending lease for the authenticated tenant
  let lease = await Lease.findOne({
    tenant: tenantId,
    status: { $in: ["active", "pending"] },
  })
    .populate("unit")
    .sort({ createdAt: -1 });

  // If no lease in DB yet, check if unit is directly assigned
  if (!lease) {
    const assignedUnit = await Unit.findOne({ currentTenant: tenantId });
    if (assignedUnit) {
      return {
        tenantName,
        hasLease: true,
        status: "active",
        unit: {
          id: assignedUnit._id,
          unitNumber: assignedUnit.unitNumber,
          roomType: assignedUnit.roomType,
          monthlyRent: assignedUnit.monthlyRent,
          floor: assignedUnit.floor,
          capacity: assignedUnit.capacity,
          description: assignedUnit.description,
        },
        stayDates: {
          startDate: new Date(),
          endDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000), // default 6-month term
          daysRemaining: 180,
        },
        parameters: {
          monthlyRent: assignedUnit.monthlyRent,
          deposit: assignedUnit.monthlyRent,
          terms: "Standard 6-month boarding house agreement.",
        },
      };
    }

    return { tenantName, hasLease: false, message: "No active lease found." };
  }

  // Count whole calendar days so the dashboard, the next-payment card and
  // this page always show the same remaining count.
  const now = new Date();
  const end = new Date(lease.endDate);
  const msPerDay = 1000 * 60 * 60 * 24;
  const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysRemaining = Math.max(0, Math.round((endDay - today) / msPerDay));

  return {
    tenantName,
    hasLease: true,
    leaseId: lease._id,
    status: lease.status,
    unit: lease.unit
      ? {
          id: lease.unit._id,
          unitNumber: lease.unit.unitNumber,
          roomType: lease.unit.roomType,
          monthlyRent: lease.unit.monthlyRent,
          floor: lease.unit.floor,
          capacity: lease.unit.capacity,
          description: lease.unit.description,
        }
      : null,
    stayDates: {
      startDate: lease.startDate,
      endDate: lease.endDate,
      daysRemaining,
    },
    parameters: {
      monthlyRent: lease.monthlyRent,
      deposit: lease.deposit,
      terms: lease.terms,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// T-014 | GET /api/tenant/lease
// Tenant views assigned unit information, contract stay dates, and active lease parameters.
// ─────────────────────────────────────────────────────────────────────────────
exports.getLease = async (req, res) => {
  try {
    const payload = await buildLeasePayload(req.tenant.id);
    return res.status(200).json(payload);
  } catch (err) {
    console.error("[TENANT LEASE ERROR]", err);
    return res.status(500).json({ message: "Server error retrieving lease information." });
  }
};

// GET /api/tenant/lease/export/pdf
exports.exportLeasePdf = async (req, res) => {
  try {
    const payload = await buildLeasePayload(req.tenant.id);
    if (!payload.hasLease) {
      return res.status(404).json({ message: "No active lease found." });
    }
    const pdf = await leasePdf(payload, payload.tenantName);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${exportFilename("lease-contract")}"`);
    return res.status(200).send(pdf);
  } catch (err) {
    console.error("[TENANT LEASE PDF ERROR]", err);
    return res.status(500).json({ message: "Could not generate the PDF." });
  }
};
