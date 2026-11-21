require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const Landlady = require("../models/Landlady");
const Billing = require("../models/Billing");
const Payment = require("../models/Payment");

async function seedReceiptHistory() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const email = "christianglanz1234@gmail.com";
  let tenant = await Tenant.findOne({ email });

  if (!tenant) {
    tenant = await Tenant.findOne({
      $or: [
        { firstName: /christian/i, lastName: /manseguiao/i },
        { firstName: /christian/i },
      ],
    });
  }

  if (!tenant) {
    console.error("Tenant Christian Glanz Manseguiao not found!");
    process.exit(1);
  }

  console.log(`Found tenant: ${tenant.firstName} ${tenant.lastName} (${tenant.email}, id: ${tenant._id})`);

  const landlady = await Landlady.findOne({});
  const landladyId = landlady ? landlady._id : null;

  // ── 1. Create Historical Paid Billings ────────────────────────────────────
  // October 2026
  let octBill = await Billing.findOne({
    tenant: tenant._id,
    billingMonth: new Date("2026-10-01T00:00:00.000Z"),
  });
  if (!octBill) {
    octBill = await Billing.create({
      tenant: tenant._id,
      billingMonth: new Date("2026-10-01T00:00:00.000Z"),
      rentAmount: 1100,
      utilityCharges: [],
      applianceFees: [],
      dueDate: new Date("2026-10-27T00:00:00.000Z"),
      gracePeriodDays: 3,
      penaltyPerDay: 0,
      status: "paid",
      reviewStatus: "approved",
      approvedAt: new Date("2026-10-05T09:30:00.000Z"),
    });
  } else {
    octBill.status = "paid";
    await octBill.save();
  }

  // September 2026
  let sepBill = await Billing.findOne({
    tenant: tenant._id,
    billingMonth: new Date("2026-09-01T00:00:00.000Z"),
  });
  if (!sepBill) {
    sepBill = await Billing.create({
      tenant: tenant._id,
      billingMonth: new Date("2026-09-01T00:00:00.000Z"),
      rentAmount: 1100,
      utilityCharges: [],
      applianceFees: [],
      dueDate: new Date("2026-09-27T00:00:00.000Z"),
      gracePeriodDays: 3,
      penaltyPerDay: 0,
      status: "paid",
      reviewStatus: "approved",
      approvedAt: new Date("2026-09-04T14:15:00.000Z"),
    });
  } else {
    sepBill.status = "paid";
    await sepBill.save();
  }

  // August 2026
  let augBill = await Billing.findOne({
    tenant: tenant._id,
    billingMonth: new Date("2026-08-01T00:00:00.000Z"),
  });
  if (!augBill) {
    augBill = await Billing.create({
      tenant: tenant._id,
      billingMonth: new Date("2026-08-01T00:00:00.000Z"),
      rentAmount: 1100,
      utilityCharges: [],
      applianceFees: [],
      dueDate: new Date("2026-08-27T00:00:00.000Z"),
      gracePeriodDays: 3,
      penaltyPerDay: 0,
      status: "paid",
      reviewStatus: "approved",
      approvedAt: new Date("2026-08-03T11:00:00.000Z"),
    });
  } else {
    augBill.status = "paid";
    await augBill.save();
  }

  // ── 2. Create Approved Payment Receipts ──────────────────────────────────
  const dummyReceipts = [
    {
      tenant: tenant._id,
      billing: octBill._id,
      amount: 1100,
      type: "rent",
      method: "qr",
      referenceNumber: "GCASH-20261005-901842",
      status: "approved",
      reviewedBy: landladyId,
      reviewedAt: new Date("2026-10-05T10:00:00.000Z"),
      reviewNote: "Verified GCash payment for Room 101 October rent.",
      createdAt: new Date("2026-10-05T09:30:00.000Z"),
    },
    {
      tenant: tenant._id,
      billing: sepBill._id,
      amount: 1100,
      type: "rent",
      method: "cash",
      referenceNumber: "CASH-20260904-0012",
      status: "approved",
      reviewedBy: landladyId,
      reviewedAt: new Date("2026-09-04T14:20:00.000Z"),
      reviewNote: "In-person cash handover at boardinghouse office.",
      createdAt: new Date("2026-09-04T14:15:00.000Z"),
    },
    {
      tenant: tenant._id,
      billing: augBill._id,
      amount: 1100,
      type: "rent",
      method: "qr",
      referenceNumber: "MAYA-20260803-348211",
      status: "approved",
      reviewedBy: landladyId,
      reviewedAt: new Date("2026-08-03T11:20:00.000Z"),
      reviewNote: "Maya QR payment confirmed for August rent.",
      createdAt: new Date("2026-08-03T11:00:00.000Z"),
    },
    {
      tenant: tenant._id,
      billing: null,
      amount: 1000,
      type: "reservation",
      method: "qr",
      referenceNumber: "RES-20260728-119854",
      status: "approved",
      reviewedBy: landladyId,
      reviewedAt: new Date("2026-07-28T16:00:00.000Z"),
      reviewNote: "Room 101 advance security reservation deposit verified.",
      createdAt: new Date("2026-07-28T15:45:00.000Z"),
    },
  ];

  for (const r of dummyReceipts) {
    const existing = await Payment.findOne({ referenceNumber: r.referenceNumber });
    if (!existing) {
      await Payment.create(r);
      console.log(`✓ Created approved receipt: ${r.referenceNumber} (${r.method.toUpperCase()} ₱${r.amount})`);
    } else {
      existing.status = "approved";
      existing.reviewedAt = r.reviewedAt;
      existing.billing = r.billing;
      await existing.save();
      console.log(`✓ Updated receipt to approved: ${r.referenceNumber}`);
    }
  }

  const approvedCount = await Payment.countDocuments({ tenant: tenant._id, status: "approved" });
  console.log(`\n🎉 Success! Total approved receipts for ${tenant.firstName}: ${approvedCount}`);

  await mongoose.disconnect();
}

seedReceiptHistory().catch((err) => {
  console.error("Error seeding receipt history:", err);
  process.exit(1);
});

