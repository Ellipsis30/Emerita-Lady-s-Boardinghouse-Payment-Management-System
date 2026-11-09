require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const Tenant = require("../models/Tenant");
const Unit = require("../models/Unit");
const Lease = require("../models/Lease");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");
const Notification = require("../models/Notification");

const REAL_TENANT_EMAIL = "christianglanz1234@gmail.com";
const DEMO_PASSWORD = "Tenant123!";
const DEMO_EMAILS = [
  "maria.santos@example.com",
  "juan.delacruz@example.com",
  "ana.reyes@example.com",
  "pedro.bautista@example.com",
  "liza.mendoza@example.com",
];
const DEMO_UNIT_NUMBERS = ["Room 102", "Room 103", "Room 201", "Room 202", "Room 203", "Room 301", "Room 302", "Room 303"];

const DEMO_TENANTS = [
  {
    firstName: "Maria", lastName: "Santos", email: DEMO_EMAILS[0], phone: "09171234567",
    unit: { unitNumber: "Room 102", roomType: "Single", monthlyRent: 1800, floor: 1, capacity: 1 },
    lease: { startDate: "2026-06-01", endDate: "2026-12-01", deposit: 1800 },
    bill: { dueDate: "2026-11-15", rentAmount: 1800, status: "unpaid", utilityCharges: [] },
    payment: { amount: 1800, method: "qr", referenceNumber: "PAY-20261005-MARIA1", date: "2026-10-05" },
  },
  {
    firstName: "Juan", lastName: "Dela Cruz", email: DEMO_EMAILS[1], phone: "09181234567",
    unit: { unitNumber: "Room 103", roomType: "Double", monthlyRent: 2200, floor: 1, capacity: 2 },
    lease: { startDate: "2026-05-01", endDate: "2026-11-30", deposit: 2200 },
    bill: { dueDate: "2026-11-10", rentAmount: 2200, status: "paid", utilityCharges: [] },
    payment: { amount: 2200, method: "cash", referenceNumber: "PAY-20261108-JUAN01", date: "2026-11-08" },
  },
  {
    firstName: "Ana", lastName: "Reyes", email: DEMO_EMAILS[2], phone: "09191234567",
    unit: { unitNumber: "Room 201", roomType: "Bedspace", monthlyRent: 900, floor: 2, capacity: 4 },
    lease: { startDate: "2026-07-01", endDate: "2027-01-01", deposit: 900 },
    bill: { dueDate: "2026-11-05", rentAmount: 900, status: "overdue", utilityCharges: [], gracePeriodDays: 3, penaltyPerDay: 50 },
    payment: { amount: 900, method: "qr", referenceNumber: "PAY-20261003-ANA001", date: "2026-10-03" },
  },
  {
    firstName: "Pedro", lastName: "Bautista", email: DEMO_EMAILS[3], phone: "09201234567",
    unit: { unitNumber: "Room 202", roomType: "Single", monthlyRent: 1800, floor: 2, capacity: 1 },
    lease: { startDate: "2026-08-01", endDate: "2027-02-01", deposit: 1800 },
    bill: { dueDate: "2026-11-25", rentAmount: 1800, status: "unpaid", utilityCharges: [{ label: "Water", amount: 300 }] },
    payment: { amount: 2100, method: "qr", referenceNumber: "PAY-20261025-PEDRO1", date: "2026-10-25" },
  },
  {
    firstName: "Liza", lastName: "Mendoza", email: DEMO_EMAILS[4], phone: "09211234567",
    unit: { unitNumber: "Room 203", roomType: "Deluxe", monthlyRent: 2500, floor: 2, capacity: 2 },
    lease: { startDate: "2026-09-01", endDate: "2027-03-01", deposit: 2500 },
    bill: { dueDate: "2026-11-30", rentAmount: 2500, status: "unpaid", utilityCharges: [], applianceFees: [{ name: "Aircon", amount: 200 }] },
    payment: { amount: 2700, method: "qr", referenceNumber: "PAY-20261030-LIZA01", date: "2026-10-30" },
  },
];

const AVAILABLE_UNITS = [
  { unitNumber: "Room 301", roomType: "Single", monthlyRent: 1800, floor: 3, capacity: 1 },
  { unitNumber: "Room 302", roomType: "Double", monthlyRent: 2200, floor: 3, capacity: 2 },
  { unitNumber: "Room 303", roomType: "Bedspace", monthlyRent: 900, floor: 3, capacity: 4 },
];

async function run() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const password = await bcrypt.hash(DEMO_PASSWORD, 10);

  // ── Remove previous demo tenants and their records ──────────────────────
  const oldDemoTenants = await Tenant.find({ email: { $in: DEMO_EMAILS } }).select("_id").lean();
  const oldDemoIds = oldDemoTenants.map((t) => t._id);
  if (oldDemoIds.length) {
    await Promise.all([
      Payment.deleteMany({ tenant: { $in: oldDemoIds } }),
      Billing.deleteMany({ tenant: { $in: oldDemoIds } }),
      Lease.deleteMany({ tenant: { $in: oldDemoIds } }),
      Tenant.deleteMany({ _id: { $in: oldDemoIds } }),
    ]);
  }
  await Unit.deleteMany({ unitNumber: { $in: DEMO_UNIT_NUMBERS } });

  // ── Remove orphan demo records left from earlier test data ──────────────
  const tenantIds = (await Tenant.find({}).select("_id").lean()).map((t) => t._id);
  await Promise.all([
    Lease.deleteMany({ tenant: { $nin: tenantIds } }),
    Payment.deleteMany({ tenant: { $nin: tenantIds } }),
  ]);

  // ── Real tenant: clean test payments and reset unit / lease / bill ──────
  const realTenant = await Tenant.findOne({ email: REAL_TENANT_EMAIL });
  if (!realTenant) throw new Error(`Real tenant ${REAL_TENANT_EMAIL} was not found.`);

  await Payment.deleteMany({ tenant: realTenant._id, billing: null, receiptImage: null });
  const oldRealBillings = await Billing.find({ tenant: realTenant._id }).select("_id").lean();
  await Payment.deleteMany({
    tenant: realTenant._id,
    billing: { $in: oldRealBillings.map((b) => b._id) },
  });
  await Promise.all([
    Lease.deleteMany({ tenant: realTenant._id }),
    Billing.deleteMany({ tenant: realTenant._id }),
    Unit.deleteMany({ currentTenant: realTenant._id }),
  ]);

  const realUnit = await Unit.create({
    unitNumber: "Room 101",
    roomType: "Single",
    monthlyRent: 1800,
    status: "occupied",
    floor: 1,
    capacity: 1,
    description: "Single room assigned to Christian Glanz Manseguiao.",
    currentTenant: realTenant._id,
  });

  await Lease.create({
    tenant: realTenant._id,
    unit: realUnit._id,
    startDate: new Date("2026-11-03T00:00:00.000Z"),
    endDate: new Date("2027-05-03T00:00:00.000Z"),
    monthlyRent: 1800,
    deposit: 1800,
    status: "active",
  });

  await Billing.create({
    tenant: realTenant._id,
    billingMonth: new Date("2026-11-01T00:00:00.000Z"),
    rentAmount: 1800,
    utilityCharges: [],
    applianceFees: [],
    dueDate: new Date("2026-11-27T00:00:00.000Z"),
    gracePeriodDays: 0,
    penaltyPerDay: 0,
    cutOffDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    status: "unpaid",
    reviewStatus: "sent",
    approvedAt: new Date(),
  });

  // Seed historical approved receipts for Christian
  const octBillReal = await Billing.create({
    tenant: realTenant._id,
    billingMonth: new Date("2026-10-01T00:00:00.000Z"),
    rentAmount: 1800,
    dueDate: new Date("2026-10-27T00:00:00.000Z"),
    status: "paid",
    reviewStatus: "approved",
    approvedAt: new Date("2026-10-05T09:30:00.000Z"),
  });
  const sepBillReal = await Billing.create({
    tenant: realTenant._id,
    billingMonth: new Date("2026-09-01T00:00:00.000Z"),
    rentAmount: 1800,
    dueDate: new Date("2026-09-27T00:00:00.000Z"),
    status: "paid",
    reviewStatus: "approved",
    approvedAt: new Date("2026-09-04T14:15:00.000Z"),
  });
  const augBillReal = await Billing.create({
    tenant: realTenant._id,
    billingMonth: new Date("2026-08-01T00:00:00.000Z"),
    rentAmount: 1800,
    dueDate: new Date("2026-08-27T00:00:00.000Z"),
    status: "paid",
    reviewStatus: "approved",
    approvedAt: new Date("2026-08-03T11:00:00.000Z"),
  });

  await Payment.insertMany([
    {
      tenant: realTenant._id,
      billing: octBillReal._id,
      amount: 1800,
      type: "rent",
      method: "qr",
      referenceNumber: "GCASH-20261005-901842",
      status: "approved",
      reviewedAt: new Date("2026-10-05T10:00:00.000Z"),
      reviewNote: "Verified GCash payment for Room 101 October rent.",
      createdAt: new Date("2026-10-05T09:30:00.000Z"),
    },
    {
      tenant: realTenant._id,
      billing: sepBillReal._id,
      amount: 1800,
      type: "rent",
      method: "cash",
      referenceNumber: "CASH-20260904-0012",
      status: "approved",
      reviewedAt: new Date("2026-09-04T14:20:00.000Z"),
      reviewNote: "In-person cash handover at boardinghouse office.",
      createdAt: new Date("2026-09-04T14:15:00.000Z"),
    },
    {
      tenant: realTenant._id,
      billing: augBillReal._id,
      amount: 1800,
      type: "rent",
      method: "qr",
      referenceNumber: "MAYA-20260803-348211",
      status: "approved",
      reviewedAt: new Date("2026-08-03T11:20:00.000Z"),
      reviewNote: "Maya QR payment confirmed for August rent.",
      createdAt: new Date("2026-08-03T11:00:00.000Z"),
    },
    {
      tenant: realTenant._id,
      billing: null,
      amount: 1000,
      type: "reservation",
      method: "qr",
      referenceNumber: "RES-20260728-119854",
      status: "approved",
      reviewedAt: new Date("2026-07-28T16:00:00.000Z"),
      reviewNote: "Room 101 advance security reservation deposit verified.",
      createdAt: new Date("2026-07-28T15:45:00.000Z"),
    },
  ]);

  // ── Demo tenants ────────────────────────────────────────────────────────
  for (const demo of DEMO_TENANTS) {
    const tenant = await Tenant.create({
      firstName: demo.firstName,
      lastName: demo.lastName,
      email: demo.email,
      phone: demo.phone,
      password,
      isActive: true,
    });

    const unit = await Unit.create({
      ...demo.unit,
      status: "occupied",
      description: `Demo seed unit for ${demo.firstName} ${demo.lastName}.`,
      currentTenant: tenant._id,
    });

    await Lease.create({
      tenant: tenant._id,
      unit: unit._id,
      startDate: new Date(demo.lease.startDate),
      endDate: new Date(demo.lease.endDate),
      monthlyRent: demo.unit.monthlyRent,
      deposit: demo.lease.deposit,
      status: "active",
    });

    const bill = await Billing.create({
      tenant: tenant._id,
      billingMonth: new Date("2026-11-01T00:00:00.000Z"),
      rentAmount: demo.bill.rentAmount,
      utilityCharges: demo.bill.utilityCharges || [],
      applianceFees: demo.bill.applianceFees || [],
      dueDate: new Date(demo.bill.dueDate),
      gracePeriodDays: demo.bill.gracePeriodDays || 0,
      penaltyPerDay: demo.bill.penaltyPerDay || 0,
      cutOffDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      status: demo.bill.status,
      reviewStatus: "sent",
      approvedAt: new Date(),
    });

    await Payment.create({
      tenant: tenant._id,
      billing: bill._id,
      amount: demo.payment.amount,
      type: "rent",
      method: demo.payment.method,
      referenceNumber: demo.payment.referenceNumber,
      receiptImage: null,
      status: "approved",
      reviewedAt: new Date(demo.payment.date),
      reviewNote: "Demo seed payment",
    });
  }

  await Unit.insertMany(
    AVAILABLE_UNITS.map((unit) => ({
      ...unit,
      status: "available",
      description: "Demo seed available unit.",
      currentTenant: null,
    }))
  );

  // ── Seed notifications for tenants ──────────────────────────────────────
  const allTenants = await Tenant.find({});
  const now = new Date();
  await Notification.deleteMany({ tenant: { $in: allTenants.map(t => t._id) } });

  for (const t of allTenants) {
    const bill = await Billing.findOne({ tenant: t._id }).sort({ dueDate: 1 });
    const billAmount = bill ? `₱${Number(bill.rentAmount).toLocaleString("en-PH", { minimumFractionDigits: 2 })}` : "₱1,800.00";
    await Notification.insertMany([
      {
        tenant: t._id,
        type: "announcement",
        title: "New Digital QR & Stripe Card Payments Available",
        message: "You can now settle your monthly room rent and reservations via Landlady GCash / Maya QR codes or instant automated card checkout with Stripe on the 'Pay Now' page.",
        isRead: false,
        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
      {
        tenant: t._id,
        type: "reminder",
        title: "Service Cut-off Notice Warning",
        message: `Notice: The deadline for unpaid rent (${billAmount}) is approaching. Please settle your bill or upload your payment receipt to avoid boardinghouse service cut-off.`,
        isRead: false,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: t._id,
        type: "announcement",
        title: "Quiet Hours & Main Gate Lock Policy",
        message: "Friendly reminder to all boardinghouse residents: Quiet hours start at 10:00 PM daily. The main gate is secured at 10:30 PM for tenant safety. Please notify the landlady in advance for late arrivals.",
        isRead: true,
        createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: t._id,
        type: "announcement",
        title: "Scheduled Water Tank Maintenance & Cleaning",
        message: "Please be advised that the overhead water tank will undergo scheduled cleaning this Saturday from 9:00 AM to 1:00 PM. Water service will be temporarily interrupted during this period.",
        isRead: true,
        createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: t._id,
        type: "reminder",
        title: "Monthly Rent Payment Reminder",
        message: `A friendly reminder that your monthly rent of ${billAmount} has been posted. You may submit proof of payment via digital QR upload or hand over cash directly to the office.`,
        isRead: true,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: t._id,
        type: "billing",
        title: "November 2026 Billing Statement Dispatched",
        message: `Your monthly statement for November 2026 (${billAmount}) has been officially generated and dispatched. Please view your Billing Statement tab for breakdown details.`,
        isRead: true,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      },
    ]);
  }

  const counts = await Promise.all([
    Tenant.countDocuments(),
    Unit.countDocuments(),
    Lease.countDocuments(),
    Billing.countDocuments(),
    Payment.countDocuments(),
    Notification.countDocuments(),
  ]);
  console.log(`Seeded: ${counts[0]} tenants, ${counts[1]} units, ${counts[2]} leases, ${counts[3]} billings, ${counts[4]} payments, ${counts[5]} notifications.`);
  console.log(`Demo tenant login password: ${DEMO_PASSWORD}`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
