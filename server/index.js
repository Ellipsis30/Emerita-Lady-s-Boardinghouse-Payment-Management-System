require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const tenantAuthRouter = require("./routes/tenantAuth");
const passwordResetRouter = require("./routes/passwordReset");

const app = express();
app.use(cors());
app.use(express.json());

<<<<<<< HEAD

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/landlady", require("./routes/landladyAuth"));

=======
// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/landlady", require("./routes/landladyAuth"));
>>>>>>> 5a2b747b5776e240c2118cbe27343dee2e713f02
app.get("/", (req, res) => {
  res.send("Emerita Boardinghouse server is running");
});

app.use("/api/tenant/auth", tenantAuthRouter);
app.use("/api/tenant/auth", passwordResetRouter);

// ── Database + Server ─────────────────────────────────────────────────────────
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    app.listen(5000, () => console.log("Server running on port 5000"));
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });