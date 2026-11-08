const express = require("express");
const authTenant = require("../middleware/authTenant");
const tenantCutoffController = require("../controllers/tenantCutoffController");

const router = express.Router();

router.get("/", authTenant, tenantCutoffController.getCutoff);

module.exports = router;
