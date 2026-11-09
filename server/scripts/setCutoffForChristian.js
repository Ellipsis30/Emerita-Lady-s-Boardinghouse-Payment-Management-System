require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const Billing = require("../models/Billing");

async function main() {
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

  // Target: Cut-off is exactly 5 days from today
  const now = new Date();
  const cutoff = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  cutoff.setUTCHours(23, 59, 59, 999);

  // Check how daysLeft will be computed:
  const daysLeft = Math.ceil(
    (Date.UTC(
      cutoff.getUTCFullYear(),
      cutoff.getUTCMonth(),
      cutoff.getUTCDate()
    ) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) /
      (24 * 60 * 60 * 1000)
  );

  console.log(`Computed daysLeft: ${daysLeft} days until cut-off date (${cutoff.toISOString().split("T")[0]})`);

  // Find existing unpaid/overdue bill or create/update it
  let bill = await Billing.findOne({
    tenant: tenant._id,
    status: { $in: ["unpaid", "overdue"] },
  }).sort({ dueDate: 1 });

  if (!bill) {
    console.log("No unpaid bill found. Creating an unpaid bill...");
    bill = new Billing({
      tenant: tenant._id,
      billingMonth: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
      rentAmount: 1800,
      utilityCharges: [],
      applianceFees: [],
      dueDate: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
      gracePeriodDays: 3,
      penaltyPerDay: 0,
      cutOffDate: cutoff,
      status: "unpaid",
      reviewStatus: "sent",
      approvedAt: new Date(),
    });
  } else {
    console.log(`Found existing bill (${bill._id}). Updating cutOffDate and status...`);
    bill.cutOffDate = cutoff;
    bill.status = "unpaid";
    if (!bill.rentAmount) bill.rentAmount = 1800;
  }

  await bill.save();
  console.log("✅ Successfully updated bill for Christian Glanz Manseguiao:");
  console.log({
    billingId: bill._id,
    status: bill.status,
    rentAmount: bill.rentAmount,
    dueDate: bill.dueDate,
    cutOffDate: bill.cutOffDate,
    daysLeft,
  });

  await mongoose.disconnect();
  console.log("Disconnected from MongoDB.");
}

main().catch((err) => {
  console.error("Error setting cutoff:", err);
  process.exit(1);
});

