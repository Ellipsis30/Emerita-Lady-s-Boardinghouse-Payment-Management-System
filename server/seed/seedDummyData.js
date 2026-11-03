require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const Tenant = require("../models/Tenant");
const Landlady = require("../models/Landlady");
const Billing = require("../models/Billing");
const Notification = require("../models/Notification");
const Unit = require("../models/Unit");

const DEMO_PASSWORD = process.env.DUMMY_SEED_PASSWORD || "LocalDemoOnly!2026";
const ids = {
  tenantOne: "66f000000000000000000001",
  tenantTwo: "66f000000000000000000002",
  landlady: "66f000000000000000000003",
  currentBill: "66f000000000000000000101",
  paidBill: "66f000000000000000000102",
  secondTenantBill: "66f000000000000000000103",
  reminder: "66f000000000000000000201",
  billingNotice: "66f000000000000000000202",
  announcement: "66f000000000000000000203",
  unit102: "66f000000000000000000099",
  unit201: "66f000000000000000000098",
  unit203: "66f000000000000000000097",
  unit103: "66f000000000000000000096",
};

async function insertIfMissing(Model, id, document) {
  await Model.updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $setOnInsert: document },
    { upsert: true }
  );
}

async function run() {
  if (process.env.ALLOW_DUMMY_SEED !== "true") {
    throw new Error("Set ALLOW_DUMMY_SEED=true to confirm this is a disposable demo database.");
  }
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await insertIfMissing(Tenant, ids.tenantOne, {
    firstName: "Alex",
    lastName: "Demo",
    email: "alex.demo@example.com",
    password: passwordHash,
  });
  await insertIfMissing(Tenant, ids.tenantTwo, {
    firstName: "Jamie",
    lastName: "Sample",
    email: "jamie.sample@example.com",
    password: passwordHash,
  });
  await insertIfMissing(Landlady, ids.landlady, {
    fullName: "Demo Landlady",
    email: "landlady.demo@example.com",
    passwordHash,
    accountStatus: "active",
  });

  await insertIfMissing(Billing, ids.currentBill, {
    tenant: new mongoose.Types.ObjectId(ids.tenantOne),
    billingMonth: new Date("2026-10-01T00:00:00.000Z"),
    rentAmount: 12000,
    utilityCharges: [
      { label: "Electricity", amount: 850 },
      { label: "Water", amount: 250 },
    ],
    dueDate: new Date("2026-10-02T00:00:00.000Z"),
    gracePeriodDays: 3,
    penaltyPerDay: 100,
    cutOffDate: new Date("2026-10-05T00:00:00.000Z"),
    status: "unpaid",
  });
  await insertIfMissing(Billing, ids.paidBill, {
    tenant: new mongoose.Types.ObjectId(ids.tenantOne),
    billingMonth: new Date("2026-09-01T00:00:00.000Z"),
    rentAmount: 12000,
    utilityCharges: [{ label: "Utilities", amount: 950 }],
    dueDate: new Date("2026-09-05T00:00:00.000Z"),
    gracePeriodDays: 3,
    penaltyPerDay: 100,
    cutOffDate: null,
    status: "paid",
  });
  await insertIfMissing(Billing, ids.secondTenantBill, {
    tenant: new mongoose.Types.ObjectId(ids.tenantTwo),
    billingMonth: new Date("2026-10-01T00:00:00.000Z"),
    rentAmount: 10000,
    utilityCharges: [{ label: "Water", amount: 200 }],
    dueDate: new Date("2026-10-05T00:00:00.000Z"),
    gracePeriodDays: 3,
    penaltyPerDay: 100,
    cutOffDate: new Date("2026-10-10T00:00:00.000Z"),
    status: "unpaid",
  });

  const tenantId = new mongoose.Types.ObjectId(ids.tenantOne);
  await insertIfMissing(Notification, ids.reminder, {
    tenant: tenantId,
    type: "reminder",
    title: "Rent due soon",
    message: "Your October rent is due on October 2, 2026.",
    isRead: false,
  });
  await insertIfMissing(Notification, ids.billingNotice, {
    tenant: tenantId,
    type: "billing",
    title: "October bill available",
    message: "Your October rent and utility charges are ready to review.",
    isRead: false,
  });
  await insertIfMissing(Notification, ids.announcement, {
    tenant: tenantId,
    type: "announcement",
    title: "Water service notice",
    message: "Scheduled water maintenance is planned for October 7, 2026.",
    isRead: true,
  });

  await insertIfMissing(Unit, ids.unit102, {
    unitNumber: "Room 102",
    roomType: "Deluxe",
    monthlyRent: 1500,
    status: "available",
    floor: 1,
    capacity: 2,
    description: "Spacious deluxe room with private balcony",
    currentTenant: null,
  });
  await insertIfMissing(Unit, ids.unit201, {
    unitNumber: "Room 201",
    roomType: "Bedspace",
    monthlyRent: 800,
    status: "available",
    floor: 2,
    capacity: 4,
    description: "Air-conditioned shared bedspace",
    currentTenant: null,
  });
  await insertIfMissing(Unit, ids.unit203, {
    unitNumber: "Room 203",
    roomType: "Single",
    monthlyRent: 1200,
    status: "available",
    floor: 2,
    capacity: 1,
    description: "Quiet single room near study area",
    currentTenant: null,
  });
  await insertIfMissing(Unit, ids.unit103, {
    unitNumber: "Room 103",
    roomType: "Single",
    monthlyRent: 1800,
    status: "available",
    floor: 1,
    capacity: 1,
    description: "Single room on 1st floor",
    currentTenant: null,
  });

  console.log("Demo tenant, landlady, billing, notification, and unit records are ready.");
  console.log("Demo account password:", DEMO_PASSWORD);
}

run()
  .catch((err) => {
    console.error("Dummy seed failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });