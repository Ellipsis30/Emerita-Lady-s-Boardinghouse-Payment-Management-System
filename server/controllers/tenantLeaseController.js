const Lease = require("../models/Lease");
const Unit = require("../models/Unit");

// ─────────────────────────────────────────────────────────────────────────────
// T-014 | GET /api/tenant/lease
// Tenant views assigned unit information, contract stay dates, and active lease parameters.
// ─────────────────────────────────────────────────────────────────────────────
exports.getLease = async (req, res) => {
  try {
    const tenantId = req.tenant.id;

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
        return res.status(200).json({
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
        });
      }

      return res.status(200).json({ hasLease: false, message: "No active lease found." });
    }

    // Calculate days remaining in contract
    const now = new Date();
    const end = new Date(lease.endDate);
    const msPerDay = 1000 * 60 * 60 * 24;
    const daysRemaining = Math.max(0, Math.ceil((end - now) / msPerDay));

    return res.status(200).json({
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
    });
  } catch (err) {
    console.error("[TENANT LEASE ERROR]", err);
    return res.status(500).json({ message: "Server error retrieving lease information." });
  }
};
