/**
 * seedDemoTenants.js  —  Emerita Boardinghouse Demo Seed (v2)
 * ─────────────────────────────────────────────────────────────
 * Creates 15 demo tenants across 20 rooms with varied billing statuses.
 * Safe to re-run: wipes old demo data first, preserves real tenant account.
 *
 * Usage (from /server directory):
 *   node seed/seedDemoTenants.js
 *
 * Requirements:
 *   • MONGO_URI in server/.env points to your Atlas cluster
 *   • REAL_TENANT_EMAIL below matches a registered tenant account in Atlas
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

// ── Config ───────────────────────────────────────────────────────────────────
const REAL_TENANT_EMAIL = "christianglanz1234@gmail.com"; // must already exist in Atlas
const DEMO_PASSWORD     = "Tenant123!";

// ── 15 Demo Tenants ──────────────────────────────────────────────────────────
const DEMO_TENANTS = [
  // Floor 1
  {
    firstName: "Maria",    lastName: "Santos",
    email: "maria.santos@demo.emerita.ph",    phone: "09171000001",
    unit: "Room 101", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 1800,
    applianceFees: [],
    dueDate: "2026-11-15", gracePeriodDays: 3, penaltyPerDay: 50,
    payMethod: "qr",   payRef: "GCASH-20261105-M001", payDate: "2026-11-05",
  },
  {
    firstName: "Juan",     lastName: "Dela Cruz",
    email: "juan.delacruz@demo.emerita.ph",   phone: "09181000002",
    unit: "Room 102", billStatus: "unpaid",  reviewStatus: "sent",
    rentAmount: 2200,
    applianceFees: [],
    dueDate: "2026-11-10", gracePeriodDays: 5, penaltyPerDay: 75,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Ana",      lastName: "Reyes",
    email: "ana.reyes@demo.emerita.ph",       phone: "09191000003",
    unit: "Room 103", billStatus: "overdue", reviewStatus: "sent",
    rentAmount: 900,
    applianceFees: [{ name: "Electric Fan", amount: 100 }],
    dueDate: "2026-10-30", gracePeriodDays: 2, penaltyPerDay: 30,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Pedro",    lastName: "Bautista",
    email: "pedro.bautista@demo.emerita.ph",  phone: "09201000004",
    unit: "Room 104", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 1800,
    applianceFees: [{ name: "Rice Cooker", amount: 150 }],
    dueDate: "2026-11-25", gracePeriodDays: 3, penaltyPerDay: 50,
    payMethod: "cash", payRef: "CASH-20261108-P004", payDate: "2026-11-08",
  },
  // Floor 2
  {
    firstName: "Liza",     lastName: "Mendoza",
    email: "liza.mendoza@demo.emerita.ph",    phone: "09211000005",
    unit: "Room 201", billStatus: "unpaid",  reviewStatus: "sent",
    rentAmount: 2500,
    applianceFees: [{ name: "Aircon", amount: 500 }],
    dueDate: "2026-11-30", gracePeriodDays: 5, penaltyPerDay: 100,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Carlo",    lastName: "Villanueva",
    email: "carlo.villanueva@demo.emerita.ph", phone: "09221000006",
    unit: "Room 202", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 1800,
    applianceFees: [],
    dueDate: "2026-11-20", gracePeriodDays: 3, penaltyPerDay: 50,
    payMethod: "qr",   payRef: "MAYA-20261103-C006", payDate: "2026-11-03",
  },
  {
    firstName: "Sofia",    lastName: "Garcia",
    email: "sofia.garcia@demo.emerita.ph",    phone: "09231000007",
    unit: "Room 203", billStatus: "overdue", reviewStatus: "sent",
    rentAmount: 900,
    applianceFees: [],
    dueDate: "2026-10-25", gracePeriodDays: 0, penaltyPerDay: 30,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Miguel",   lastName: "Torres",
    email: "miguel.torres@demo.emerita.ph",   phone: "09241000008",
    unit: "Room 204", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 2200,
    applianceFees: [{ name: "Electric Fan", amount: 100 }, { name: "Rice Cooker", amount: 150 }],
    dueDate: "2026-11-18", gracePeriodDays: 3, penaltyPerDay: 75,
    payMethod: "bank", payRef: "BDO-20261101-T008", payDate: "2026-11-01",
  },
  // Floor 3
  {
    firstName: "Rosa",     lastName: "Fernandez",
    email: "rosa.fernandez@demo.emerita.ph",  phone: "09251000009",
    unit: "Room 301", billStatus: "unpaid",  reviewStatus: "sent",
    rentAmount: 1800,
    applianceFees: [],
    dueDate: "2026-11-28", gracePeriodDays: 5, penaltyPerDay: 50,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Andres",   lastName: "Cruz",
    email: "andres.cruz@demo.emerita.ph",     phone: "09261000010",
    unit: "Room 302", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 2500,
    applianceFees: [{ name: "Aircon", amount: 500 }],
    dueDate: "2026-11-12", gracePeriodDays: 3, penaltyPerDay: 100,
    payMethod: "qr",   payRef: "GCASH-20261110-A010", payDate: "2026-11-10",
  },
  {
    firstName: "Elena",    lastName: "Lopez",
    email: "elena.lopez@demo.emerita.ph",     phone: "09271000011",
    unit: "Room 303", billStatus: "overdue", reviewStatus: "sent",
    rentAmount: 900,
    applianceFees: [],
    dueDate: "2026-10-20", gracePeriodDays: 2, penaltyPerDay: 30,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Ramon",    lastName: "Aquino",
    email: "ramon.aquino@demo.emerita.ph",    phone: "09281000012",
    unit: "Room 304", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 2200,
    applianceFees: [{ name: "Electric Fan", amount: 100 }],
    dueDate: "2026-11-22", gracePeriodDays: 3, penaltyPerDay: 75,
    payMethod: "cash", payRef: "CASH-20261107-R012", payDate: "2026-11-07",
  },
  // Floor 4
  {
    firstName: "Carla",    lastName: "Navarro",
    email: "carla.navarro@demo.emerita.ph",   phone: "09291000013",
    unit: "Room 401", billStatus: "unpaid",  reviewStatus: "draft",
    rentAmount: 1800,
    applianceFees: [],
    dueDate: "2026-12-05", gracePeriodDays: 5, penaltyPerDay: 50,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Dante",    lastName: "Reyes",
    email: "dante.reyes@demo.emerita.ph",     phone: "09301000014",
    unit: "Room 402", billStatus: "unpaid",  reviewStatus: "approved",
    rentAmount: 2500,
    applianceFees: [{ name: "Aircon", amount: 500 }, { name: "Rice Cooker", amount: 150 }],
    dueDate: "2026-12-01", gracePeriodDays: 5, penaltyPerDay: 100,
    payMethod: null, payRef: null, payDate: null,
  },
  {
    firstName: "Irene",    lastName: "Castillo",
    email: "irene.castillo@demo.emerita.ph",  phone: "09311000015",
    unit: "Room 403", billStatus: "paid",    reviewStatus: "sent",
    rentAmount: 1800,
    applianceFees: [{ name: "Electric Fan", amount: 100 }],
    dueDate: "2026-11-14", gracePeriodDays: 3, penaltyPerDay: 50,
    payMethod: "stripe", payRef: "STRIPE-20261109-I015", payDate: "2026-11-09",
  },
];

// Email list used for cleanup
const DEMO_EMAILS = DEMO_TENANTS.map((t) => t.email);

// ── 20 rooms total: 15 occupied (above) + 5 available ────────────────────────
const ALL_ROOMS = [
  // Floor 1 (4 occupied + 1 available)
  { unitNumber: "Room 101", roomType: "Single",   monthlyRent: 1800, floor: 1, capacity: 1 },
  { unitNumber: "Room 102", roomType: "Double",   monthlyRent: 2200, floor: 1, capacity: 2 },
  { unitNumber: "Room 103", roomType: "Bedspace", monthlyRent: 900,  floor: 1, capacity: 4 },
  { unitNumber: "Room 104", roomType: "Single",   monthlyRent: 1800, floor: 1, capacity: 1 },
  { unitNumber: "Room 105", roomType: "Double",   monthlyRent: 2200, floor: 1, capacity: 2 },  // available
  // Floor 2 (4 occupied + 1 available)
  { unitNumber: "Room 201", roomType: "Deluxe",   monthlyRent: 2500, floor: 2, capacity: 1 },
  { unitNumber: "Room 202", roomType: "Single",   monthlyRent: 1800, floor: 2, capacity: 1 },
  { unitNumber: "Room 203", roomType: "Bedspace", monthlyRent: 900,  floor: 2, capacity: 4 },
  { unitNumber: "Room 204", roomType: "Double",   monthlyRent: 2200, floor: 2, capacity: 2 },
  { unitNumber: "Room 205", roomType: "Single",   monthlyRent: 1800, floor: 2, capacity: 1 },  // available
  // Floor 3 (4 occupied + 1 available)
  { unitNumber: "Room 301", roomType: "Single",   monthlyRent: 1800, floor: 3, capacity: 1 },
  { unitNumber: "Room 302", roomType: "Deluxe",   monthlyRent: 2500, floor: 3, capacity: 1 },
  { unitNumber: "Room 303", roomType: "Bedspace", monthlyRent: 900,  floor: 3, capacity: 4 },
  { unitNumber: "Room 304", roomType: "Double",   monthlyRent: 2200, floor: 3, capacity: 2 },
  { unitNumber: "Room 305", roomType: "Bedspace", monthlyRent: 900,  floor: 3, capacity: 4 },  // available
  // Floor 4 (3 occupied + 2 available)
  { unitNumber: "Room 401", roomType: "Single",   monthlyRent: 1800, floor: 4, capacity: 1 },
  { unitNumber: "Room 402", roomType: "Deluxe",   monthlyRent: 2500, floor: 4, capacity: 1 },
  { unitNumber: "Room 403", roomType: "Single",   monthlyRent: 1800, floor: 4, capacity: 1 },
  { unitNumber: "Room 404", roomType: "Double",   monthlyRent: 2200, floor: 4, capacity: 2 },  // available
  { unitNumber: "Room 405", roomType: "Deluxe",   monthlyRent: 2500, floor: 4, capacity: 1 },  // maintenance
];

// Rooms that aren't assigned to a demo tenant
const AVAILABLE_ROOMS = ["Room 105", "Room 205", "Room 305", "Room 404"];
const MAINTENANCE_ROOMS = ["Room 405"];

// ── Helpers ───────────────────────────────────────────────────────────────────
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

// ── Main seed ─────────────────────────────────────────────────────────────────
async function run() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to Atlas.\n");

  const password = await bcrypt.hash(DEMO_PASSWORD, 10);

  // ── 1. Clean up old demo data ──────────────────────────────────────────────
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

  // Remove all rooms that the seed manages (re-create fresh below)
  const allRoomNumbers = ALL_ROOMS.map((r) => r.unitNumber);
  await Unit.deleteMany({ unitNumber: { $in: allRoomNumbers } });
  console.log(`  Removed ${allRoomNumbers.length} old room(s).\n`);

  // ── 2. Create all 20 rooms (initially available, no tenant) ───────────────
  console.log("Creating 20 rooms...");
  const roomMap = {}; // unitNumber → Unit doc
  for (const r of ALL_ROOMS) {
    let status = "occupied";
    if (AVAILABLE_ROOMS.includes(r.unitNumber))   status = "available";
    if (MAINTENANCE_ROOMS.includes(r.unitNumber)) status = "maintenance";

    const unit = await Unit.create({
      unitNumber:   r.unitNumber,
      roomType:     r.roomType,
      monthlyRent:  r.monthlyRent,
      floor:        r.floor,
      capacity:     r.capacity,
      status,
      description:  `Demo room ${r.unitNumber} — ${r.roomType} on Floor ${r.floor}.`,
      currentTenant: null,
    });
    roomMap[r.unitNumber] = unit;
  }
  console.log("  20 rooms created.\n");

  // ── 3. Seed real tenant (if present) ──────────────────────────────────────
  const realTenant = await Tenant.findOne({ email: REAL_TENANT_EMAIL });
  if (realTenant) {
    console.log(`Found real tenant: ${REAL_TENANT_EMAIL}. Resetting their data...`);

    const oldReal = await Billing.find({ tenant: realTenant._id }).select("_id").lean();
    await Promise.all([
      Payment.deleteMany({ tenant: realTenant._id }),
      Billing.deleteMany({ tenant: realTenant._id }),
      Lease.deleteMany({ tenant: realTenant._id }),
      Unit.deleteMany({ currentTenant: realTenant._id }),
    ]);

    // Assign Room 101 → real tenant
    const realUnit = roomMap["Room 101"];
    realUnit.currentTenant = realTenant._id;
    realUnit.status = "occupied";
    await realUnit.save();

    const ls = leaseStart(2);
    const le = leaseEnd(ls, 6);
    await Lease.create({
      tenant: realTenant._id, unit: realUnit._id,
      startDate: ls, endDate: le,
      monthlyRent: 1800, deposit: 1800, status: "active",
    });

    // Nov bill (current, sent)
    const novBill = await Billing.create({
      tenant: realTenant._id,
      billingMonth: new Date("2026-11-01"),
      rentAmount: 1800, utilityCharges: [], applianceFees: [],
      dueDate: new Date("2026-11-27"),
      gracePeriodDays: 0, penaltyPerDay: 0,
      cutOffDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      status: "unpaid", reviewStatus: "sent", approvedAt: new Date(),
    });

    // Historical paid bills
    for (const [mo, label, ref] of [
      ["2026-10-01", "2026-10-27", "GCASH-20261005-901842"],
      ["2026-09-01", "2026-09-27", "CASH-20260904-0012"],
      ["2026-08-01", "2026-08-27", "MAYA-20260803-348211"],
    ]) {
      const hBill = await Billing.create({
        tenant: realTenant._id,
        billingMonth: new Date(mo),
        rentAmount: 1800,
        dueDate: new Date(label),
        status: "paid", reviewStatus: "approved",
        approvedAt: new Date(label),
      });
      await Payment.create({
        tenant: realTenant._id, billing: hBill._id,
        amount: 1800, type: "rent", method: "qr",
        referenceNumber: ref, status: "approved",
        reviewedAt: new Date(label), reviewNote: "Demo historical payment.",
      });
    }

    console.log("  Real tenant data reset.\n");
  } else {
    console.log(`  Real tenant (${REAL_TENANT_EMAIL}) not found — skipping real tenant setup.\n`);
  }

  // ── 4. Create 15 demo tenants ─────────────────────────────────────────────
  console.log("Creating 15 demo tenants...");
  const allTenantDocs = [];

  const leaseDurations = [4, 6, 6, 6, 8, 5, 6, 6, 5, 6, 6, 6, 7, 8, 6];
  const leaseStartsAgo = [5, 6, 4, 3, 7, 2, 4, 5, 3, 6, 4, 5, 1, 2, 3];

  for (let i = 0; i < DEMO_TENANTS.length; i++) {
    const demo = DEMO_TENANTS[i];

    // Create tenant account
    const tenant = await Tenant.create({
      firstName: demo.firstName,
      lastName:  demo.lastName,
      email:     demo.email,
      phone:     demo.phone,
      password,
      isActive: true,
    });

    // Link unit to tenant
    const unit = roomMap[demo.unit];
    unit.currentTenant = tenant._id;
    unit.status = "occupied";
    await unit.save();

    // Lease
    const ls = leaseStart(leaseStartsAgo[i]);
    const le = leaseEnd(ls, leaseDurations[i]);
    await Lease.create({
      tenant: tenant._id, unit: unit._id,
      startDate: ls, endDate: le,
      monthlyRent: unit.monthlyRent,
      deposit: unit.monthlyRent,
      status: "active",
    });

    // Current November bill
    const bill = await Billing.create({
      tenant: tenant._id,
      billingMonth: new Date("2026-11-01"),
      rentAmount: demo.rentAmount,
      utilityCharges: [],
      applianceFees: demo.applianceFees || [],
      dueDate: new Date(demo.dueDate),
      gracePeriodDays: demo.gracePeriodDays,
      penaltyPerDay: demo.penaltyPerDay,
      cutOffDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: demo.billStatus,
      reviewStatus: demo.reviewStatus,
      approvedAt: demo.reviewStatus !== "draft" ? new Date() : null,
    });

    // Payment record (only for paid tenants)
    if (demo.billStatus === "paid" && demo.payMethod && demo.payRef) {
      await Payment.create({
        tenant: tenant._id,
        billing: bill._id,
        amount: demo.rentAmount + (demo.applianceFees || []).reduce((s, f) => s + f.amount, 0),
        type: "rent",
        method: demo.payMethod,
        referenceNumber: demo.payRef,
        receiptImage: null,
        status: "approved",
        reviewedAt: new Date(demo.payDate),
        reviewNote: "Demo seed payment — verified.",
      });
    }

    allTenantDocs.push(tenant);
    process.stdout.write(`  [${i + 1}/15] ${demo.firstName} ${demo.lastName} → ${demo.unit} (bill: ${demo.billStatus}, review: ${demo.reviewStatus})\n`);
  }

  // ── 5. Seed notifications for all demo tenants ────────────────────────────
  console.log("\nSeeding notifications...");
  const now = new Date();

  for (const tenant of allTenantDocs) {
    const bill = await Billing.findOne({ tenant: tenant._id }).sort({ dueDate: 1 });
    const billAmt = bill
      ? `₱${Number(bill.rentAmount).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`
      : "₱1,800.00";

    await Notification.deleteMany({ tenant: tenant._id });
    await Notification.insertMany([
      {
        tenant: tenant._id, type: "announcement",
        title: "New Digital QR & Stripe Card Payments Available",
        message: "You can now settle monthly rent via GCash/Maya QR codes or instant Stripe card checkout on the 'Pay Now' page.",
        isRead: false,
        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id, type: "reminder",
        title: "Service Cut-off Notice Warning",
        message: `Notice: The deadline for unpaid rent (${billAmt}) is approaching. Please settle your bill or upload your payment receipt.`,
        isRead: false,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id, type: "announcement",
        title: "Quiet Hours & Main Gate Lock Policy",
        message: "Quiet hours start at 10:00 PM daily. The main gate is secured at 10:30 PM. Notify the landlady in advance for late arrivals.",
        isRead: true,
        createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id, type: "announcement",
        title: "Scheduled Water Tank Maintenance",
        message: "The overhead water tank will undergo scheduled cleaning this Saturday from 9:00 AM to 1:00 PM. Water will be temporarily interrupted.",
        isRead: true,
        createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      },
      {
        tenant: tenant._id, type: "billing",
        title: "November 2026 Billing Statement Dispatched",
        message: `Your monthly statement for November 2026 (${billAmt}) has been generated. View your Billing Statement tab for breakdown details.`,
        isRead: true,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      },
    ]);
  }

  // ── 6. Final counts ───────────────────────────────────────────────────────
  const [tCount, uCount, lCount, bCount, pCount, nCount] = await Promise.all([
    Tenant.countDocuments(),
    Unit.countDocuments(),
    Lease.countDocuments(),
    Billing.countDocuments(),
    Payment.countDocuments(),
    Notification.countDocuments(),
  ]);

  console.log("\n────────────────────────────────────────────");
  console.log("Seed complete!");
  console.log(`  Tenants:       ${tCount}`);
  console.log(`  Units/Rooms:   ${uCount}`);
  console.log(`  Leases:        ${lCount}`);
  console.log(`  Billing docs:  ${bCount}`);
  console.log(`  Payments:      ${pCount}`);
  console.log(`  Notifications: ${nCount}`);
  console.log("────────────────────────────────────────────");
  console.log(`Demo tenant password: ${DEMO_PASSWORD}`);
  console.log("\nRoom summary:");
  console.log("  Occupied:    15 rooms (Room 101–104, 201–204, 301–304, 401–403)");
  console.log("  Available:    4 rooms (Room 105, 205, 305, 404)");
  console.log("  Maintenance:  1 room  (Room 405)");
  console.log("\nBill status breakdown (15 tenants):");
  console.log("  paid:    7 tenants (Maria, Pedro, Carlo, Miguel, Andres, Ramon, Irene)");
  console.log("  unpaid:  5 tenants (Juan, Liza, Rosa, Carla, Dante)");
  console.log("  overdue: 3 tenants (Ana, Sofia, Elena)");
  console.log("\nReview status breakdown:");
  console.log("  sent:     13 tenants");
  console.log("  approved:  1 tenant (Dante)");
  console.log("  draft:     1 tenant (Carla)");

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("\nSeed failed:", err.message);
  process.exit(1);
});
