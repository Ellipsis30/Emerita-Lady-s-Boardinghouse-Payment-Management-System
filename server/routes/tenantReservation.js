const express = require("express");
const authTenant = require("../middleware/authTenant");

// ── FEATURE FLAG: blocks all reservation routes when toggled OFF ──
const featureFlag = require("../middleware/featureFlag");

const router = express.Router();
router.use(featureFlag("reservation"));

const tenantReservationController = require("../controllers/tenantReservationController");

// ─────────────────────────────────────────────────────────────────────────────
// T-015 | GET /api/tenant/reservation/units
// Lists available units that can be reserved.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/units", authTenant, tenantReservationController.getUnits);

// ─────────────────────────────────────────────────────────────────────────────
// T-015 | POST /api/tenant/reservation
// Tenant submits a room reservation fee to lock the unit before tenancy.
//
// Rules:
//   - Unit must be available.
//   - Creates a pending payment (type: 'reservation', status: 'pending').
//   - Marks unit status as 'locked'.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/", authTenant, tenantReservationController.createReservation);

// ─────────────────────────────────────────────────────────────────────────────
// T-016 | POST /api/tenant/reservation/reassign-notice
// Boarding tenant asks the landlady to reassign their room. No fee is charged.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/reassign-notice", authTenant, tenantReservationController.sendReassignNotice);

module.exports = router;
