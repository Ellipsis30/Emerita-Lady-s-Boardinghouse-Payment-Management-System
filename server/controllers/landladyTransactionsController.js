// server/controllers/landladyTransactionsController.js
// L-010: Landlady overviews all verified transactions / receipts and deposit lock records
//
// Mounted at: /api/landlady/transactions
//
// GET /
// Query Params:
//   - tenantId: string (filter by tenant)
//   - month: number (1-12) or YYYY-MM
//   - type: "rent" | "reservation" | "other" | "all"
//   - method: "qr" | "cash" | "bank" | "all"
//   - page: number (default: 1)
//   - limit: number (default: 10)

const mongoose = require("mongoose");

const Payment = require("../models/Payment");
const Unit = require("../models/Unit");

// GET: List transactions with filters, pagination, total sum, and locked units overview
exports.listTransactions = async (req, res) => {
  try {
    const {
      tenantId,
      month,
      type,
      method,
      page = 1,
      limit = 10,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    // Base filter: Only approved payments represent verified transactions
    const queryFilter = { status: "approved" };

    // Tenant filter
    if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
      queryFilter.tenant = tenantId;
    }

    // Type filter
    if (type && type !== "all" && ["rent", "reservation", "other"].includes(type.toLowerCase())) {
      queryFilter.type = type.toLowerCase();
    }

    // Method filter
    if (method && method !== "all" && ["qr", "cash", "bank"].includes(method.toLowerCase())) {
      queryFilter.method = method.toLowerCase();
    }

    // Month filter (handles both 1-12 integer or "YYYY-MM" string)
    if (month && month !== "all") {
      if (typeof month === "string" && month.includes("-")) {
        const [yearStr, monthStr] = month.split("-");
        const y = parseInt(yearStr, 10);
        const m = parseInt(monthStr, 10);
        if (!isNaN(y) && !isNaN(m)) {
          const startDate = new Date(Date.UTC(y, m - 1, 1));
          const endDate = new Date(Date.UTC(y, m, 1));
          queryFilter.createdAt = { $gte: startDate, $lt: endDate };
        }
      } else {
        const m = parseInt(month, 10);
        if (!isNaN(m) && m >= 1 && m <= 12) {
          queryFilter.$expr = { $eq: [{ $month: "$createdAt" }, m] };
        }
      }
    }

    // ── 1. Calculate Aggregated Total for all Matching Filtered Records ──────────
    const sumResult = await Payment.aggregate([
      { $match: queryFilter },
      { $group: { _id: null, totalAmount: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);

    const totalAmount = sumResult.length > 0 ? sumResult[0].totalAmount : 0;
    const totalCount = sumResult.length > 0 ? sumResult[0].count : 0;

    // ── 2. Fetch Paginated Records with Tenant, Billing, Unit Populated ─────────
    const payments = await Payment.find(queryFilter)
      .populate("tenant", "firstName lastName email contactNumber")
      .populate("billing", "billingMonth dueDate rentAmount utilityCharges applianceFees status")
      .populate("unit", "unitNumber roomType status monthlyRent")
      .sort({ createdAt: -1, _id: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    // ── 3. Bill totals for the receipt details shown beside each payment ───────
    // Same total formula as GET /manual-payments/unpaid-bills; remaining is the
    // bill's current unpaid balance after all approved payments.
    const billingIds = payments.map((p) => p.billing && p.billing._id).filter(Boolean);
    const paidRows = billingIds.length
      ? await Payment.aggregate([
          { $match: { billing: { $in: billingIds }, status: "approved" } },
          { $group: { _id: "$billing", paid: { $sum: "$amount" } } },
        ])
      : [];
    const paidByBilling = new Map(paidRows.map((row) => [String(row._id), row.paid]));

    const billDetail = (billing) => {
      if (!billing) return null;
      const totalDue =
        billing.rentAmount +
        (billing.utilityCharges || []).reduce((sum, u) => sum + (u.amount || 0), 0) +
        (billing.applianceFees || []).reduce((sum, a) => sum + (a.amount || 0), 0);
      const paid = paidByBilling.get(String(billing._id)) || 0;
      return {
        id: billing._id,
        billingMonth: billing.billingMonth,
        dueDate: billing.dueDate,
        totalDue,
        paid,
        remainingBalance: Math.max(0, totalDue - paid),
      };
    };

    // ── 4. Fetch Locked Units Overview (Reservation Deposits Lock Status) ───────
    // Units whose status is "locked" by reservation
    const lockedUnits = await Unit.find({ status: "locked" })
      .select("unitNumber roomType monthlyRent status")
      .lean();

    // Attach active reservation payment details to locked units
    const lockedUnitsWithReservations = await Promise.all(
      lockedUnits.map(async (u) => {
        const resvPayment = await Payment.findOne({
          unit: u._id,
          type: "reservation",
          status: "approved",
        })
          .populate("tenant", "firstName lastName email")
          .sort({ createdAt: -1 })
          .lean();

        return {
          unitId: u._id,
          unitNumber: u.unitNumber,
          roomType: u.roomType,
          monthlyRent: u.monthlyRent,
          status: u.status,
          reservedBy: resvPayment && resvPayment.tenant
            ? `${resvPayment.tenant.firstName} ${resvPayment.tenant.lastName}`
            : "Unknown",
          depositAmount: resvPayment ? resvPayment.amount : 0,
          reservationDate: resvPayment ? resvPayment.createdAt : null,
          referenceNumber: resvPayment ? resvPayment.referenceNumber : null,
        };
      })
    );

    // ── 4. Serialize Response ──────────────────────────────────────────────────
    return res.json({
      success: true,
      transactions: payments.map((p) => {
        const tenantName = p.tenant
          ? `${p.tenant.firstName || ""} ${p.tenant.lastName || ""}`.trim()
          : "Unknown Tenant";
        const unitNumber = p.unit ? p.unit.unitNumber : "N/A";

        return {
          id: p._id,
          referenceNumber: p.referenceNumber,
          amount: p.amount,
          type: p.type,
          method: p.method,
          status: p.status,
          date: p.createdAt,
          tenant: {
            id: p.tenant ? p.tenant._id : null,
            name: tenantName,
            email: p.tenant ? p.tenant.email : null,
          },
          unit: {
            id: p.unit ? p.unit._id : null,
            unitNumber,
            roomType: p.unit ? p.unit.roomType : null,
          },
          billing: p.billing
            ? {
                id: p.billing._id,
                billingMonth: p.billing.billingMonth,
                dueDate: p.billing.dueDate,
              }
            : null,
          receiptImage: p.receiptImage || null,
        };
      }),
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalRecords: totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      },
      summary: {
        filteredTotalAmount: totalAmount,
        filteredCount: totalCount,
      },
      depositLockRecords: {
        lockedUnitsCount: lockedUnitsWithReservations.length,
        records: lockedUnitsWithReservations,
      },
    });
  } catch (error) {
    console.error("[LANDLADY TRANSACTIONS ERROR]", error);
    return res.status(500).json({
      message: "Unable to load transactions.",
      error: error.message,
    });
  }
};
