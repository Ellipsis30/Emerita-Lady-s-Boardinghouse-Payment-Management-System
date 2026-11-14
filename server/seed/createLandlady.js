require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const Landlady = require("../models/Landlady");

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    const email = process.env.LANDLADY_EMAIL;
    const plainPassword = process.env.LANDLADY_PASSWORD;

    if (!email || !plainPassword) {
      throw new Error("Missing LANDLADY_EMAIL or LANDLADY_PASSWORD in your .env file");
    }

    const existing = await Landlady.findOne({ email });
    if (existing) {
      if (!existing.role) {
        existing.role = "owner";
        await existing.save();
        console.log("Landlady account upgraded to owner.");
      } else {
        console.log("Landlady account already exists. Nothing to do.");
      }
      process.exit(0);
    }

    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const landlady = new Landlady({
      fullName: "Emerita",
      email,
      passwordHash: hashedPassword,
      role: "owner",
    });

    await landlady.save();
    console.log("Landlady account created:", email);
    process.exit(0);
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exit(1);
  }
}

run();