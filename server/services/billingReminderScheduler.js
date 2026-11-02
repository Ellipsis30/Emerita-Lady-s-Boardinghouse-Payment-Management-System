const cron = require("node-cron");
const { runAutomaticBillingReminders } = require("./automaticBillingReminders");

function startBillingReminderScheduler() {
  const task = cron.schedule(
    "0 9 * * *",
    async () => {
      try {
        const result = await runAutomaticBillingReminders();
        console.log("[AUTOMATIC BILLING REMINDERS]", result);
      } catch (err) {
        console.error("[AUTOMATIC BILLING REMINDERS ERROR]", err);
      }
    },
    { timezone: "Asia/Manila" }
  );

  console.log("[AUTOMATIC BILLING REMINDERS] Scheduler started for 09:00 Asia/Manila.");
  return task;
}

module.exports = startBillingReminderScheduler;
