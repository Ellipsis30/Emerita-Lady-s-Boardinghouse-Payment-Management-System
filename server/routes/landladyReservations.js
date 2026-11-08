// server/routes/landladyReservations.js
// L-018 | Landlady views and manages room reservation deposits / holding fees.
//
// Mounted at: /api/landlady/reservations
//
//   GET    /                 List reservation payments (filter by status, search, paginate)
//   GET    /:id              One reservation payment
//   PATCH  /:id/approve      pending  -> approved  (unit stays locked, ready to become a lease)
//   PATCH  /:id/reject       pending  -> rejected  (unit unlocked again)
//   PATCH  /:id/release      approved -> released  (holding fee released, unit unlocked again)
//
// A "reservation" is a Payment with type = "reservation" (created by T-015 in
// tenantReservation.js). Each action body may include { note } (max 300 chars).

const express = require("express");
const authLandlady = require("../middleware/authLandlady");
const {
  listReservations,
  getReservation,
  approveReservation,
  rejectReservation,
  releaseReservation,
} = require("../controllers/landladyReservationsController");

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/reservations?status=&search=&page=&limit=
// ─────────────────────────────────────────────────────────────────────────────
router.get("/", authLandlady, listReservations);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/landlady/reservations/:id
// ─────────────────────────────────────────────────────────────────────────────
router.get("/:id", authLandlady, getReservation);

// ─────────────────────────────────────────────────────────────────────────────
// approve / reject / release share one flow:
//   1. validate id + optional note
//   2. make sure the reservation is in the right starting status
//   3. move it to the new status with a conditional update (no double-actions)
//   4. adjust the unit lock
// ─────────────────────────────────────────────────────────────────────────────
router.patch("/:id/approve", authLandlady, approveReservation);
router.patch("/:id/reject", authLandlady, rejectReservation);
router.patch("/:id/release", authLandlady, releaseReservation);

module.exports = router;
