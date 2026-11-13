/**
 * wipeAll.js
 * ──────────
 * Clears EVERY document from EVERY collection in the Atlas database.
 * Run this when you want a completely clean slate.
 *
 * Usage (from /server directory):
 *   node seed/wipeAll.js
 *
 * After wiping, re-create accounts in this order:
 *   1. node seed/createLandlady.js       ← landlady login
 *   2. Register the real tenant via UI   ← tenant account
 *   3. node seed/seedDemoTenants.js      ← demo data + billing records
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");

async function wipe() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to Atlas. Wiping all collections...\n");

  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();

  if (collections.length === 0) {
    console.log("No collections found — database is already empty.");
    await mongoose.disconnect();
    return;
  }

  for (const col of collections) {
    const result = await db.collection(col.name).deleteMany({});
    console.log(`  Cleared: ${col.name}  (${result.deletedCount} docs removed)`);
  }

  console.log("\nDone. All collections are now empty.");
  console.log("Next steps:");
  console.log("  1. node seed/createLandlady.js");
  console.log("  2. Register real tenant via UI");
  console.log("  3. node seed/seedDemoTenants.js");

  await mongoose.disconnect();
}

wipe().catch((err) => {
  console.error("Wipe failed:", err.message);
  process.exit(1);
});

