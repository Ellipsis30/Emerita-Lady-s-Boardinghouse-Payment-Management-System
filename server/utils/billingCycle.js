const Billing = require("../models/Billing");
const Lease = require("../models/Lease");
const Unit = require("../models/Unit");

// After a rent bill is fully paid, open the next billing month so both portals
// show the next due date, amount and countdown. The next due date is one month
// after the confirmation date, the same anchor as the renewed contract, so the
// dashboard countdown and the lease countdown always agree. Rent and recurring
// fees carry over; one-time fees stay on the paid bill only. Safe to call
// twice: an existing bill for that month is returned untouched.
async function advanceBillingCycle(bill, confirmedAt = new Date()) {
  if (!bill || bill.status !== "paid") return null;

  const dueDate = addOneMonthUtc(new Date(confirmedAt));

  const billingMonth = new Date(Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), 1));
  const existing = await Billing.findOne({ tenant: bill.tenant, billingMonth });
  if (existing) return existing;

  try {
    return await Billing.create({
      tenant: bill.tenant,
      billingMonth,
      rentAmount: bill.rentAmount,
      utilityCharges: [],
      applianceFees: (bill.applianceFees || [])
        .filter((fee) => fee.recurring)
        .map((fee) => ({
          name: fee.name,
          amount: fee.amount,
          recurring: true,
          approvedAt: null,
        })),
      dueDate,
      gracePeriodDays: bill.gracePeriodDays || 0,
      penaltyPerDay: bill.penaltyPerDay || 0,
      status: "unpaid",
      reviewStatus: "draft",
    });
  } catch (err) {
    // A concurrent approval may have created the same month first.
    if (err && err.code === 11000) {
      return Billing.findOne({ tenant: bill.tenant, billingMonth });
    }
    throw err;
  }
}

// Same day next month, clamped to the month's last day (Jan 31 -> Feb 28/29).
function addOneMonthUtc(date) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();
  return new Date(Date.UTC(
    year,
    month + 1,
    Math.min(day, lastDay),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    date.getUTCMilliseconds()
  ));
}

// A confirmed monthly rent payment renews the displayed contract period:
// start = confirmation date, end = same day next month. Member Since lives on
// the Tenant document and is never touched here.
async function renewLeaseCycle(tenantId, billId = null, confirmedAt = new Date()) {
  const startDate = new Date(confirmedAt);
  const endDate = addOneMonthUtc(startDate);

  const lease = await Lease.findOne({ tenant: tenantId, status: "active" })
    .sort({ startDate: -1, createdAt: -1 });

  if (!lease) {
    // Directly assigned unit without a lease document: open one so both portals
    // show a real contract instead of the old fixed 6-month placeholder.
    const unit = await Unit.findOne({ currentTenant: tenantId }).select("_id monthlyRent").lean();
    if (!unit) return null;
    return Lease.create({
      tenant: tenantId,
      unit: unit._id,
      startDate,
      endDate,
      monthlyRent: unit.monthlyRent || 0,
      status: "active",
      lastRenewedBill: billId || null,
    });
  }

  if (billId && lease.lastRenewedBill && String(lease.lastRenewedBill) === String(billId)) {
    return lease;
  }

  lease.startDate = startDate;
  lease.endDate = endDate;
  if (billId) lease.lastRenewedBill = billId;
  await lease.save();
  return lease;
}

module.exports = { advanceBillingCycle, addOneMonthUtc, renewLeaseCycle };
