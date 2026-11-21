/**
 * seedDemoTenants.js  —  Emerita Ladies' Boarding House Real/Demo Seed
 * ─────────────────────────────────────────────────────────────────────────────
 * Based on interview data from Ms. Irene Frances Mae L. Cabrera (Owner/Landlady)
 *
 * CONFIRMED BOARDINGHOUSE PROFILE:
 *   • Name: Emerita Ladies' Boarding House
 *   • Location: Balite Compound, P-2, Barangay 3, Fortich Street, Malaybalay City
 *   • Owner: Ms. Irene Frances Mae L. Cabrera (sole decision-maker)
 *   • Opened: 2004
 *   • Total Rooms: 16 rooms
 *   • Monthly Rent: ₱1,100 fixed
 *   • Free Appliances: 3 allowed free (Smartphone, Rice Cooker, Portable Electric Fan)
 *   • Additional Appliances: ₱100/mo per extra appliance (e.g. laptop, kettle)
 *   • Room Types: Bedspace and Single Room
 *   • Due Dates: Staggered individually per tenant (not based on start date)
 *   • Grace Period: At least 5 days
 *   • Utilities: Kept at ₱0 / empty until utility inclusion is confirmed
 *   • Leases: Signed formal contracts for all active residents
 *
 * Usage (from /server directory):
 *   node seed/seedDemoTenants.js
 *
 * Demo login password for all dummy tenants: Tenant123!
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const Tenant       = require("../models/Tenant");
const Unit         = require("../models/Unit");
const Lease        = require("../models/Lease");
const Billing      = require("../models/Billing");
const Payment      = require("../models/Payment");
const Notification = require("../models/Notification");
const Landlady     = require("../models/Landlady");

// ── Configurable Defaults (Kept configurable per interview notes) ────────────
const CONFIG = {
  REAL_TENANT_EMAIL: "christianglanz1234@gmail.com", // Preserved real account
  DEMO_PASSWORD: "Tenant123!",
  MONTHLY_RENT: 1100,             // ₱1,100 fixed confirmed rent
  DEFAULT_DEPOSIT: 1100,          // ₱1,100 1-month deposit (configurable)
  GRACE_PERIOD_DAYS: 5,           // At least 5 days grace period
  DEFAULT_PENALTY_PER_DAY: 20,    // Configurable late fee per day after grace period
  EXTRA_APPLIANCE_FEE: 100,       // ₱100/mo for appliances beyond the 3 free ones
};

// ── 16 Rooms (Bedspace and Single rooms on 2 floors, ₱1,100 fixed) ───────────
const ALL_ROOMS = [
  // Floor 1 (8 Rooms)
  { unitNumber: "Room 101", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 4, status: "occupied" },
  { unitNumber: "Room 102", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 1, status: "occupied" },
  { unitNumber: "Room 103", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 4, status: "occupied" },
  { unitNumber: "Room 104", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 1, status: "occupied" },
  { unitNumber: "Room 105", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 4, status: "occupied" },
  { unitNumber: "Room 106", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 1, status: "occupied" },
  { unitNumber: "Room 107", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 4, status: "occupied" },
  { unitNumber: "Room 108", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 1, capacity: 1, status: "available" }, // available for test reservation

  // Floor 2 (8 Rooms)
  { unitNumber: "Room 201", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 4, status: "occupied" },
  { unitNumber: "Room 202", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 1, status: "occupied" },
  { unitNumber: "Room 203", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 4, status: "occupied" },
  { unitNumber: "Room 204", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 1, status: "occupied" },
  { unitNumber: "Room 205", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 4, status: "occupied" },
  { unitNumber: "Room 206", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 1, status: "occupied" },
  { unitNumber: "Room 207", roomType: "Bedspace", monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 4, status: "occupied" },
  { unitNumber: "Room 208", roomType: "Single",   monthlyRent: CONFIG.MONTHLY_RENT, floor: 2, capacity: 1, status: "available" }, // available for test reservation
];

// ── Female Tenants (Students and Working Ladies with Staggered Due Dates) ────
// Staggered due dates across the month (5th, 10th, 15th, 20th, 25th, etc.)
// 3 free appliances: smartphone, rice cooker, fan (₱0 fee). Extra appliances charged at ₱100/mo.
const DEMO_TENANTS = [
  {
    firstName: "Maria", lastName: "Santos",
    email: "maria.santos@demo.emerita.ph", phone: "09171000001",
    unit: "Room 101", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-05", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [], // Only 3 free appliances
    payMethod: "qr", payRef: "GCASH-20261104-M001", payDate: "2026-11-04",
  },
  {
    firstName: "Jessica", lastName: "Alvarez",
    email: "jessica.alvarez@demo.emerita.ph", phone: "09181000002",
    unit: "Room 102", billStatus: "unpaid", reviewStatus: "sent",
    dueDate: "2026-11-10", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [{ name: "Laptop (4th appliance)", amount: CONFIG.EXTRA_APPLIANCE_FEE }],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Ana", lastName: "Reyes",
    email: "ana.reyes@demo.emerita.ph", phone: "09191000003",
    unit: "Room 103", billStatus: "overdue", reviewStatus: "sent",
    dueDate: "2026-10-28", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Liza", lastName: "Mendoza",
    email: "liza.mendoza@demo.emerita.ph", phone: "09201000004",
    unit: "Room 104", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-15", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [{ name: "Electric Kettle (4th appliance)", amount: CONFIG.EXTRA_APPLIANCE_FEE }],
    payMethod: "cash", payRef: "CASH-20261112-L004", payDate: "2026-11-12",
  },
  {
    firstName: "Sofia", lastName: "Garcia",
    email: "sofia.garcia@demo.emerita.ph", phone: "09211000005",
    unit: "Room 105", billStatus: "unpaid", reviewStatus: "sent",
    dueDate: "2026-11-20", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Elena", lastName: "Lopez",
    email: "elena.lopez@demo.emerita.ph", phone: "09221000006",
    unit: "Room 106", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-08", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: "qr", payRef: "MAYA-20261107-E006", payDate: "2026-11-07",
  },
  {
    firstName: "Carla", lastName: "Navarro",
    email: "carla.navarro@demo.emerita.ph", phone: "09231000007",
    unit: "Room 107", billStatus: "overdue", reviewStatus: "sent",
    dueDate: "2026-10-31", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [{ name: "Hair Dryer / Iron (4th appliance)", amount: CONFIG.EXTRA_APPLIANCE_FEE }],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Irene", lastName: "Castillo",
    email: "irene.castillo@demo.emerita.ph", phone: "09241000008",
    unit: "Room 201", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-18", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: "qr", payRef: "GCASH-20261117-I008", payDate: "2026-11-17",
  },
  {
    firstName: "Bea", lastName: "Alonzo",
    email: "bea.alonzo@demo.emerita.ph", phone: "09251000009",
    unit: "Room 202", billStatus: "unpaid", reviewStatus: "sent",
    dueDate: "2026-11-25", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Camille", lastName: "Cruz",
    email: "camille.cruz@demo.emerita.ph", phone: "09261000010",
    unit: "Room 203", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-12", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [{ name: "Laptop (4th appliance)", amount: CONFIG.EXTRA_APPLIANCE_FEE }],
    payMethod: "cash", payRef: "CASH-20261110-C010", payDate: "2026-11-10",
  },
  {
    firstName: "Danica", lastName: "Ramos",
    email: "danica.ramos@demo.emerita.ph", phone: "09271000011",
    unit: "Room 204", billStatus: "unpaid", reviewStatus: "draft",
    dueDate: "2026-11-28", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Patricia", lastName: "Morales",
    email: "patricia.morales@demo.emerita.ph", phone: "09281000012",
    unit: "Room 205", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-14", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: "qr", payRef: "GCASH-20261113-P012", payDate: "2026-11-13",
  },
  {
    firstName: "Jasmine", lastName: "Dizon",
    email: "jasmine.dizon@demo.emerita.ph", phone: "09291000013",
    unit: "Room 206", billStatus: "unpaid", reviewStatus: "approved",
    dueDate: "2026-11-22", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [{ name: "Laptop (4th appliance)", amount: CONFIG.EXTRA_APPLIANCE_FEE }],
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Christine", lastName: "Flores",
    email: "christine.flores@demo.emerita.ph", phone: "09301000014",
    unit: "Room 207", billStatus: "paid", reviewStatus: "sent",
    dueDate: "2026-11-06", gracePeriodDays: 5, penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
    applianceFees: [],
    payMethod: "cash", payRef: "CASH-20261105-C014", payDate: "2026-11-05",
  },
];

const DEMO_EMAILS = DEMO_TENANTS.map((t) => t.email);

// ── Helpers ──────────────────────────────────────────────────────────────────
function leaseStart(monthsAgo) {
  const d = new Date("2026-11-01");
  d.setMonth(d.getMonth() - monthsAgo);
  return d;
}

function leaseEnd(startDate, durationMonths) {
  const d = new Date(startDate);
  d.setMonth(d.getMonth() + durationMonths);
  return d;
}

// ── Main Seed Execution ──────────────────────────────────────────────────────
async function run() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("============================================================");
  console.log("  Emerita Ladies' Boarding House — Seed Execution");
  console.log("  Owner: Ms. Irene Frances Mae L. Cabrera");
  console.log("  Location: Balite Compound, P-2, Brgy 3, Malaybalay City");
  console.log("============================================================\n");

  const password = await bcrypt.hash(CONFIG.DEMO_PASSWORD, 10);

  // ── 0. Ensure Landlady Account matches Owner Details ──────────────────────
  const landladyEmail = process.env.LANDLADY_EMAIL;
  if (landladyEmail) {
    const landlady = await Landlady.findOne({ email: landladyEmail });
    if (landlady) {
      landlady.fullName = "Ms. Irene Frances Mae L. Cabrera";
      landlady.role = "owner";
      await landlady.save();
      console.log(`✓ Landlady profile confirmed: ${landlady.fullName} (${landlady.email})`);
    }
  }

  // ── 1. Clean up old demo data ─────────────────────────────────────────────
  console.log("Cleaning old demo data...");
  const oldDemoTenants = await Tenant.find({ email: { $in: DEMO_EMAILS } }).select("_id").lean();
  const oldDemoIds = oldDemoTenants.map((t) => t._id);

  if (oldDemoIds.length) {
    await Promise.all([
      Payment.deleteMany({ tenant: { $in: oldDemoIds } }),
      Billing.deleteMany({ tenant: { $in: oldDemoIds } }),
      Lease.deleteMany({ tenant: { $in: oldDemoIds } }),
      Notification.deleteMany({ tenant: { $in: oldDemoIds } }),
      Tenant.deleteMany({ _id: { $in: oldDemoIds } }),
    ]);
    console.log(`  Removed ${oldDemoIds.length} old demo tenant(s) and their records.`);
  }

  // Remove previous room records managed by the seed
  const allRoomNumbers = ALL_ROOMS.map((r) => r.unitNumber);
  await Unit.deleteMany({ unitNumber: { $in: allRoomNumbers } });
  console.log(`  Removed old room units.`);

  // ── 2. Create the 16 Boarding House Rooms ─────────────────────────────────
  console.log(`\nCreating 16 rooms (Rate: ₱${CONFIG.MONTHLY_RENT.toLocaleString()} / Bedspace & Single)...`);
  const roomMap = {};
  for (const r of ALL_ROOMS) {
    const unit = await Unit.create({
      unitNumber:   r.unitNumber,
      roomType:     r.roomType,
      monthlyRent:  r.monthlyRent,
      floor:        r.floor,
      capacity:     r.capacity,
      status:       r.status,
      description:  `${r.roomType} unit on Floor ${r.floor} — ₱${r.monthlyRent}/month. Free smartphone, rice cooker, and electric fan allowed.`,
      currentTenant: null,
    });
    roomMap[r.unitNumber] = unit;
  }
  console.log("  ✓ 16 rooms created successfully (14 occupied, 2 available).\n");

  // ── 3. Configure Real Tenant (if account exists in Atlas) ──────────────────
  const realTenant = await Tenant.findOne({ email: CONFIG.REAL_TENANT_EMAIL });
  if (realTenant) {
    console.log(`Found real tenant: ${CONFIG.REAL_TENANT_EMAIL}. Setting up Room 101...`);

    await Promise.all([
      Payment.deleteMany({ tenant: realTenant._id }),
      Billing.deleteMany({ tenant: realTenant._id }),
      Lease.deleteMany({ tenant: realTenant._id }),
      Unit.deleteMany({ currentTenant: realTenant._id }),
    ]);

    // Assign Room 101 to real tenant
    const realUnit = roomMap["Room 101"];
    realUnit.currentTenant = realTenant._id;
    realUnit.status = "occupied";
    await realUnit.save();

    const ls = leaseStart(3);
    const le = leaseEnd(ls, 6);
    await Lease.create({
      tenant: realTenant._id,
      unit: realUnit._id,
      startDate: ls,
      endDate: le,
      monthlyRent: CONFIG.MONTHLY_RENT,
      deposit: CONFIG.DEFAULT_DEPOSIT,
      status: "active",
      terms: "Emerita Ladies' Boarding House standard contract. Signed by resident and Ms. Irene Cabrera.",
    });

    // Current November bill (due Nov 20, 5-day grace period, ₱0 utilities)
    await Billing.create({
      tenant: realTenant._id,
      billingMonth: new Date("2026-11-01"),
      rentAmount: CONFIG.MONTHLY_RENT,
      utilityCharges: [], // empty until confirmed
      applianceFees: [],  // within 3 free appliances
      dueDate: new Date("2026-11-20"),
      gracePeriodDays: CONFIG.GRACE_PERIOD_DAYS,
      penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
      cutOffDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: "unpaid",
      reviewStatus: "sent",
      approvedAt: new Date(),
    });

    // Previous paid historical statements (Oct, Sep, Aug)
    for (const [mo, label, ref, method] of [
      ["2026-10-01", "2026-10-18", "GCASH-20261018-9104", "qr"],
      ["2026-09-01", "2026-09-19", "CASH-20260919-0128", "cash"],
      ["2026-08-01", "2026-08-17", "MAYA-20260817-5421", "qr"],
    ]) {
      const hBill = await Billing.create({
        tenant: realTenant._id,
        billingMonth: new Date(mo),
        rentAmount: CONFIG.MONTHLY_RENT,
        utilityCharges: [],
        applianceFees: [],
        dueDate: new Date(label),
        gracePeriodDays: CONFIG.GRACE_PERIOD_DAYS,
        penaltyPerDay: CONFIG.DEFAULT_PENALTY_PER_DAY,
        status: "paid",
        reviewStatus: "approved",
        approvedAt: new Date(label),
      });
      await Payment.create({
        tenant: realTenant._id,
        billing: hBill._id,
        amount: CONFIG.MONTHLY_RENT,
        type: "rent",
        method,
        referenceNumber: ref,
        status: "approved",
        reviewedAt: new Date(label),
        reviewNote: "Payment verified by landlady.",
      });
    }

    console.log("  ✓ Real tenant linked to Room 101 with active contract and billing.\n");
  } else {
    console.log(`  Real tenant (${CONFIG.REAL_TENANT_EMAIL}) not found — skipping real tenant setup.\n`);
  }

  // ── 4. Create 14 Demo Tenants (Female Residents) ───────────────────────────
  console.log("Creating 14 resident demo accounts...");
  const allTenantDocs = [];
  const leaseStartsAgo = [6, 4, 8, 3, 5, 2, 7, 4, 3, 5, 2, 6, 4, 3];
  const leaseDurations = [6, 6, 12, 6, 6, 6, 12, 6, 6, 6, 6, 12, 6, 6];

  for (let i = 0; i < DEMO_TENANTS.length; i++) {
    const demo = DEMO_TENANTS[i];

    // Create resident profile
    const tenant = await Tenant.create({
      firstName: demo.firstName,
      lastName:  demo.lastName,
      email:     demo.email,
      phone:     demo.phone,
      password,
      isActive:  true,
    });

    // Link unit
    const unit = roomMap[demo.unit];
    if (unit && (!realTenant || demo.unit !== "Room 101")) {
      unit.currentTenant = tenant._id;
      unit.status = "occupied";
      await unit.save();

      // Formal lease agreement
      const ls = leaseStart(leaseStartsAgo[i]);
      const le = leaseEnd(ls, leaseDurations[i]);
      await Lease.create({
        tenant: tenant._id,
        unit: unit._id,
        startDate: ls,
        endDate: le,
        monthlyRent: unit.monthlyRent,
        deposit: CONFIG.DEFAULT_DEPOSIT,
        status: "active",
        terms: "Emerita Ladies' Boarding House standard contract. Signed by resident and Ms. Irene Cabrera.",
      });
    }

    // Monthly billing (rent ₱1,100 + any extra appliance beyond 3 free)
    const applianceTotal = (demo.applianceFees || []).reduce((s, f) => s + f.amount, 0);
    const bill = await Billing.create({
      tenant: tenant._id,
      billingMonth: new Date("2026-11-01"),
      rentAmount: CONFIG.MONTHLY_RENT,
      utilityCharges: [], // empty until confirmed
      applianceFees: demo.applianceFees || [],
      dueDate: new Date(demo.dueDate),
      gracePeriodDays: demo.gracePeriodDays,
      penaltyPerDay: demo.penaltyPerDay,
      cutOffDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: demo.billStatus,
      reviewStatus: demo.reviewStatus,
      approvedAt: demo.reviewStatus !== "draft" ? new Date() : null,
    });

    // Payment record for paid residents
    if (demo.billStatus === "paid" && demo.payMethod && demo.payRef) {
      await Payment.create({
        tenant: tenant._id,
        billing: bill._id,
        amount: CONFIG.MONTHLY_RENT + applianceTotal,
        type: "rent",
        method: demo.payMethod,
        referenceNumber: demo.payRef,
        receiptImage: null,
        status: "approved",
        reviewedAt: new Date(demo.payDate),
        reviewNote: "Verified by Ms. Irene Cabrera.",
      });
    }

    allTenantDocs.push(tenant);
    process.stdout.write(`  [${i + 1}/${DEMO_TENANTS.length}] ${demo.firstName} ${demo.lastName} → ${demo.unit} (Due: ${demo.dueDate}, Bill: ${demo.billStatus})\n`);
  }

  // ── 5. Seed Real Boarding House Announcements & Notifications ─────────────
  console.log("\nSeeding boarding house notifications and policies...");
  const now = new Date();

  for (const tenant of allTenantDocs) {
    const bill = await Billing.findOne({ tenant: tenant._id }).sort({ dueDate: 1 });
    const billTotal = bill
      ? `₱${Number(bill.rentAmount + (bill.applianceFees || []).reduce((s, a) => s + a.amount, 0)).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`
      : "₱1,100.00";

    await Notification.deleteMany({ tenant: tenant._id });
    await Notification.insertMany([
      {
        tenant: tenant._id,
        type: "announcement",
        title: "Appliance Policy Reminder (3 Free Appliances)",
        message: "Every resident is entitled to 3 free appliances: 1 smartphone, 1 personal rice cooker, and 1 portable electric fan. Additional appliances (such as laptops or electric kettles) carry a ₱100/month charge.",
        isRead: false,
        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id,
        type: "reminder",
        title: "Monthly Rent Statement Issued",
        message: `Your monthly statement for Emerita Ladies' Boarding House (${billTotal}) is ready. Please note the 5-day grace period following your assigned due date.`,
        isRead: false,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id,
        type: "announcement",
        title: "Quiet Hours & Main Gate Curfew Policy",
        message: "Quiet hours begin at 10:00 PM daily. The main compound gate is secured at 10:30 PM. Please notify Ms. Irene Cabrera in advance if your class or work schedule requires late entry.",
        isRead: true,
        createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id,
        type: "announcement",
        title: "Digital Payment Notice (GCash / Maya / Cash)",
        message: "You can pay via GCash/Maya QR codes on your 'Pay Now' page or directly in cash to Ms. Irene. Digital receipts are automatically recorded in your portal history.",
        isRead: true,
        createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
    ]);
  }

  console.log("  ✓ Boarding house notifications distributed.\n");
  console.log("============================================================");
  console.log("  Seed Complete! Real Emerita Boardinghouse Data Ready.");
  console.log("  Total Rooms: 16 (₱1,100/mo)");
  console.log("  Demo Password for all dummy residents: Tenant123!");
  console.log("============================================================\n");

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Seed execution failed:", err);
  process.exit(1);
});
