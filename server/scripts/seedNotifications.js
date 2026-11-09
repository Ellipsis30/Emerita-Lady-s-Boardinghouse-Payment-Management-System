require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const Notification = require("../models/Notification");
const Billing = require("../models/Billing");

async function seedNotifications() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const tenants = await Tenant.find({});
  if (!tenants || tenants.length === 0) {
    console.error("No tenants found in the database.");
    process.exit(1);
  }

  console.log(`Found ${tenants.length} tenant(s). Creating notifications...`);

  // Target base date = Nov 9, 2026
  const now = new Date();

  for (const tenant of tenants) {
    // Find tenant's billing if available
    const bill = await Billing.findOne({ tenant: tenant._id }).sort({ dueDate: 1 });
    const billAmount = bill ? `₱${Number(bill.rentAmount).toLocaleString("en-PH", { minimumFractionDigits: 2 })}` : "₱1,800.00";

    const dummyNotifications = [
      {
        tenant: tenant._id,
        type: "announcement",
        title: "New Digital QR & Stripe Card Payments Available",
        message: "You can now settle your monthly room rent and reservations via Landlady GCash / Maya QR codes or instant automated card checkout with Stripe on the 'Pay Now' page.",
        isRead: false,
        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000), // 2 hours ago
      },
      {
        tenant: tenant._id,
        type: "reminder",
        title: "Service Cut-off Notice Warning",
        message: `Notice: The deadline for unpaid rent (${billAmount}) is approaching. Please settle your bill or upload your payment receipt to avoid boardinghouse service cut-off.`,
        isRead: false,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000), // 1 day ago
      },
      {
        tenant: tenant._id,
        type: "announcement",
        title: "Quiet Hours & Main Gate Lock Policy",
        message: "Friendly reminder to all boardinghouse residents: Quiet hours start at 10:00 PM daily. The main gate is secured at 10:30 PM for tenant safety. Please notify the landlady in advance for late arrivals.",
        isRead: true,
        createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      },
      {
        tenant: tenant._id,
        type: "announcement",
        title: "Scheduled Water Tank Maintenance & Cleaning",
        message: "Please be advised that the overhead water tank will undergo scheduled cleaning this Saturday from 9:00 AM to 1:00 PM. Water service will be temporarily interrupted during this period.",
        isRead: true,
        createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000), // 3 days ago
      },
      {
        tenant: tenant._id,
        type: "reminder",
        title: "Monthly Rent Payment Reminder",
        message: `A friendly reminder that your monthly rent of ${billAmount} has been posted. You may submit proof of payment via digital QR upload or hand over cash directly to the office.`,
        isRead: true,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000), // 4 days ago
      },
      {
        tenant: tenant._id,
        type: "billing",
        title: "November 2026 Billing Statement Dispatched",
        message: `Your monthly statement for November 2026 (${billAmount}) has been officially generated and dispatched. Please view your Billing Statement tab for breakdown details.`,
        isRead: true,
        billings: bill ? [bill._id] : [],
        createdAt: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000), // 6 days ago
      },
    ];

    // Remove existing notifications for this tenant to avoid infinite duplicates
    await Notification.deleteMany({ tenant: tenant._id });

    // Insert dummy notifications
    await Notification.insertMany(dummyNotifications);
    console.log(`✓ Inserted 6 notifications for ${tenant.firstName} ${tenant.lastName} (${tenant.email})`);
  }

  const totalCount = await Notification.countDocuments();
  console.log(`\n🎉 Done! Total notifications in database: ${totalCount}`);

  await mongoose.disconnect();
}

seedNotifications().catch(err => {
  console.error("Error seeding notifications:", err);
  process.exit(1);
});

