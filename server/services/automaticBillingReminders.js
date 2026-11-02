const Billing = require("../models/Billing");
const Tenant = require("../models/Tenant");
const Notification = require("../models/Notification");
const sendEmail = require("../utils/sendEmail");

const START_DAYS_BEFORE_DUE = 10;

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Manila",
  });
}

function billTotal(bill) {
  const utilities = (bill.utilityCharges || []).reduce((sum, item) => sum + item.amount, 0);
  const appliances = (bill.applianceFees || []).reduce((sum, item) => sum + item.amount, 0);
  return (bill.rentAmount || 0) + utilities + appliances;
}

function isEligible(bill, now) {
  if (!bill.tenant || bill.status === "paid") return false;
  if (bill.cutOffDate && now >= new Date(bill.cutOffDate)) return false;

  const firstReminderAt = new Date(bill.dueDate);
  firstReminderAt.setDate(firstReminderAt.getDate() - START_DAYS_BEFORE_DUE);
  return now >= firstReminderAt;
}

function buildMessage(tenant, bill) {
  const firstName = tenant.firstName || "Tenant";
  const amount = formatPeso(billTotal(bill));
  const title = "Automatic payment reminder";
  return {
    title,
    subject: `Emerita Boardinghouse - ${title}`,
    message: `Hi ${firstName}, your billing statement totaling ${amount} is unpaid. The due date is ${formatDate(bill.dueDate)}. Please settle your payment as soon as possible.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#222">
        <h2>Automatic payment reminder</h2>
        <p>Hi ${firstName},</p>
        <p>Your Emerita Boardinghouse billing statement is still unpaid.</p>
        <p><strong>Billing month:</strong> ${formatDate(bill.billingMonth)}</p>
        <p><strong>Due date:</strong> ${formatDate(bill.dueDate)}</p>
        <p><strong>Amount before late penalties:</strong> ${amount}</p>
        <p>Please settle your payment as soon as possible.</p>
      </div>`,
  };
}

async function runAutomaticBillingReminders(now = new Date()) {
  const bills = await Billing.find({
    status: { $in: ["unpaid", "overdue"] },
    reviewStatus: "sent",
  })
    .populate("tenant", "firstName lastName email isActive")
    .lean();

  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const results = { checked: bills.length, sent: 0, skipped: 0, failed: 0 };

  for (const bill of bills) {
    if (!isEligible(bill, now) || !bill.tenant?.email || bill.tenant.isActive === false) {
      results.skipped += 1;
      continue;
    }

    const alreadySent = await Notification.exists({
      tenant: bill.tenant._id,
      type: "reminder",
      billings: bill._id,
      sentBy: null,
      createdAt: { $gte: startOfDay },
    });
    if (alreadySent) {
      results.skipped += 1;
      continue;
    }

    const content = buildMessage(bill.tenant, bill);
    try {
      await sendEmail({ to: bill.tenant.email, subject: content.subject, html: content.html });
      await Notification.create({
        tenant: bill.tenant._id,
        type: "reminder",
        title: content.title,
        message: content.message,
        sentBy: null,
        billings: [bill._id],
      });
      results.sent += 1;
    } catch (err) {
      results.failed += 1;
      console.error("[AUTOMATIC BILLING REMINDER ERROR]", bill._id, err);
    }
  }

  return results;
}

module.exports = { runAutomaticBillingReminders, isEligible, START_DAYS_BEFORE_DUE };
