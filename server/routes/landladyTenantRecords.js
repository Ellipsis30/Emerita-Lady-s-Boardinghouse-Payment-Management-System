// server/routes/landladyTenantRecords.js
// L-017 | Landlady manages tenant records, unit assignments, stay/payment history.
//
// Mounted at: /api/landlady/tenants  (same base as L-008's landladyTenants.js,
// registered AFTER it). L-008 already owns GET / (the tenant list + billing
// status), so this file does NOT re-implement the list. It reuses
// getBillingStatus() exported from landladyTenantsController.js and adds:
//
//   POST   /                 Create a tenant record with a temporary password
//   GET    /:id              Full record: profile, unit, lease dates, stay + payment history
//   PATCH  /:id              Edit contact details
//   PATCH  /:id/deactivate   Deactivate (optionally ending the stay and freeing the unit)
//   PATCH  /:id/reactivate   Reactivate a deactivated record
//   PUT    /:id/unit         Assign OR move a tenant to a unit (one active tenant per unit)
//   DELETE /:id              Permanently delete a tenant; requires force when history exists

const express = require("express");
const router = express.Router();
const authLandlady = require("../middleware/authLandlady");
const landladyTenantRecordsController = require("../controllers/landladyTenantRecordsController");

router.post("/", authLandlady, landladyTenantRecordsController.createTenant);

router.get("/:id", authLandlady, landladyTenantRecordsController.getTenantRecord);

router.patch("/:id", authLandlady, landladyTenantRecordsController.updateTenantRecord);

router.patch("/:id/deactivate", authLandlady, landladyTenantRecordsController.deactivateTenant);

router.patch("/:id/reactivate", authLandlady, landladyTenantRecordsController.reactivateTenant);

router.put("/:id/unit", authLandlady, landladyTenantRecordsController.assignUnit);

router.delete("/:id", authLandlady, landladyTenantRecordsController.deleteTenant);

module.exports = router;
