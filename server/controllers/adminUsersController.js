// ============================================================
// server/controllers/adminUsersController.js
// ── USER MANAGEMENT (owner only) ────────────────────────────
//
// GET   /api/admin/admins        List admin accounts + areas
// POST  /api/admin/admins        Create an admin or a tenant
// PATCH /api/admin/admins/:id    Change the checklist (demote/promote)
//
// The area guard in authLandlady makes this section owner-only.
// ============================================================

const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const Landlady = require("../models/Landlady");
const Tenant = require("../models/Tenant");
const logActivity = require("../utils/logActivity");
const {
  AREAS,
  MIN_ADMIN_PERMISSIONS,
  normalizePermissions,
  isAdminPermissions,
} = require("../config/adminPermissions");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function shape(doc) {
  const role = doc.role || "owner";
  const permissions = role === "owner" ? AREAS.map((area) => area.key) : doc.permissions || [];
  return {
    id: doc._id,
    fullName: doc.fullName,
    email: doc.email,
    role,
    permissions,
    isAdmin: role === "owner" || isAdminPermissions(permissions),
    accountStatus: doc.accountStatus,
    createdAt: doc.createdAt,
  };
}

function audit(req, action, description, target) {
  return logActivity(req, {
    actor: { type: "landlady", id: req.landlady.id },
    action,
    description,
    target,
  });
}

// Returns the tenant account for a demoted admin, creating one if needed.
// The bcrypt hash is copied as-is: both models store the same hash format.
async function ensureTenant(admin) {
  let tenant = await Tenant.findOne({ email: admin.email });

  if (!tenant) {
    const parts = String(admin.fullName || "Admin").trim().split(/\s+/);
    tenant = await Tenant.create({
      firstName: parts[0] || "Admin",
      lastName: parts.slice(1).join(" ") || parts[0] || "Account",
      email: admin.email,
      password: admin.passwordHash,
    });
    return tenant;
  }

  if (tenant.isActive === false) {
    tenant.isActive = true;
    tenant.deactivatedAt = null;
    tenant.deactivationReason = "";
  }
  // Keep the tenant password in step with the admin account.
  tenant.password = admin.passwordHash;
  await tenant.save();
  return tenant;
}

exports.listAdmins = async (req, res) => {
  try {
    const admins = await Landlady.find()
      .select("fullName email role permissions accountStatus createdAt")
      .sort({ createdAt: 1 })
      .lean();

    return res.json({
      admins: admins.map(shape),
      areas: AREAS,
      minPermissions: MIN_ADMIN_PERMISSIONS,
    });
  } catch (err) {
    console.error("[ADMIN USERS LIST ERROR]", err);
    return res.status(500).json({ message: "Server error loading admin accounts." });
  }
};

exports.createAccount = async (req, res) => {
  const { fullName, email, password, permissions } = req.body || {};
  const name = typeof fullName === "string" ? fullName.trim() : "";
  const mail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const pass = typeof password === "string" ? password : "";
  const picked = normalizePermissions(permissions);

  if (!name) return res.status(400).json({ message: "Full name is required." });
  if (!EMAIL_RE.test(mail)) return res.status(400).json({ message: "Enter a valid email address." });
  if (pass.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters." });

  try {
    const existingAdmin = await Landlady.findOne({ email: mail });
    if (existingAdmin) {
      return res.status(409).json({
        message: "An admin with this email already exists. Change their areas in the list below.",
      });
    }

    const existingTenant = await Tenant.findOne({ email: mail });
    const passwordHash = await bcrypt.hash(pass, 10);

    if (isAdminPermissions(picked)) {
      const admin = await Landlady.create({
        fullName: name,
        email: mail,
        passwordHash,
        role: "admin",
        permissions: picked,
        accountStatus: "active",
        tenantAccount: existingTenant ? existingTenant._id : null,
      });

      if (existingTenant && existingTenant.isActive !== false) {
        existingTenant.isActive = false;
        existingTenant.deactivatedAt = new Date();
        existingTenant.deactivationReason = "Promoted to admin.";
        await existingTenant.save();
      }

      await audit(
        req,
        "admin.created",
        `Created admin account for ${name} with ${picked.length} of ${AREAS.length} areas.`,
        mail
      );

      return res.status(201).json({
        message: `${name} is now an admin.`,
        accountType: "admin",
        admin: shape(admin),
      });
    }

    if (existingTenant) {
      return res.status(409).json({ message: "A tenant with this email already exists." });
    }

    const parts = name.split(/\s+/);
    const tenant = await Tenant.create({
      firstName: parts[0],
      lastName: parts.slice(1).join(" ") || parts[0],
      email: mail,
      password: passwordHash,
      isActive: true,
    });

    await audit(
      req,
      "admin.created_as_tenant",
      `Created ${name} as a tenant: ${picked.length} of ${AREAS.length} areas ticked (admin needs ${MIN_ADMIN_PERMISSIONS}).`,
      mail
    );

    return res.status(201).json({
      message: `${name} was created as a tenant because fewer than ${MIN_ADMIN_PERMISSIONS} areas are ticked.`,
      accountType: "tenant",
      tenant: { id: tenant._id, fullName: name, email: tenant.email },
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: "That email is already in use." });
    }
    console.error("[ADMIN USERS CREATE ERROR]", err);
    return res.status(500).json({ message: "Server error creating the account." });
  }
};

// PATCH /api/admin/admins/:id/status — enable or disable an admin login
// without touching their permission checklist.
exports.setAccountStatus = async (req, res) => {
  const { accountStatus } = req.body || {};

  if (!["active", "inactive"].includes(accountStatus)) {
    return res.status(400).json({ message: "accountStatus must be active or inactive." });
  }

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Admin account not found." });
    }
    const admin = await Landlady.findById(req.params.id);
    if (!admin) return res.status(404).json({ message: "Admin account not found." });

    if ((admin.role || "owner") === "owner") {
      return res.status(403).json({ message: "The owner account cannot be disabled." });
    }

    if (accountStatus === "active" && !isAdminPermissions(admin.permissions)) {
      return res.status(409).json({
        message: "Give this account at least 5 areas before enabling it.",
      });
    }

    admin.accountStatus = accountStatus;
    await admin.save();

    await audit(
      req,
      accountStatus === "active" ? "admin.enabled" : "admin.disabled",
      `${accountStatus === "active" ? "Enabled" : "Disabled"} the admin account for ${admin.fullName}.`,
      admin.email
    );

    return res.json({
      message: `${admin.fullName}'s account was ${accountStatus === "active" ? "enabled" : "disabled"}.`,
      admin: shape(admin),
    });
  } catch (err) {
    console.error("[ADMIN USERS STATUS ERROR]", err);
    return res.status(500).json({ message: "Server error updating the account status." });
  }
};

exports.updatePermissions = async (req, res) => {
  const { permissions, confirmDemotion } = req.body || {};
  const picked = normalizePermissions(permissions);

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Admin account not found." });
    }
    const admin = await Landlady.findById(req.params.id);
    if (!admin) return res.status(404).json({ message: "Admin account not found." });

    if ((admin.role || "owner") === "owner") {
      return res.status(403).json({ message: "The owner account cannot be changed." });
    }

    const willBeAdmin = isAdminPermissions(picked);

    if (!willBeAdmin && !confirmDemotion) {
      return res.status(409).json({
        code: "DEMOTION_CONFIRM_REQUIRED",
        message: `Saving this checklist turns ${admin.fullName} into a tenant and blocks admin access.`,
        permissions: picked,
      });
    }

    if (!willBeAdmin) {
      const tenant = await ensureTenant(admin);
      admin.permissions = picked;
      admin.accountStatus = "inactive";
      admin.tenantAccount = tenant._id;
      await admin.save();

      await audit(
        req,
        "admin.demoted",
        `Demoted ${admin.fullName} to tenant: ${picked.length} of ${AREAS.length} areas left (admin needs ${MIN_ADMIN_PERMISSIONS}).`,
        admin.email
      );

      return res.json({
        message: `${admin.fullName} was demoted to a tenant.`,
        accountType: "tenant",
        admin: shape(admin),
      });
    }

    admin.permissions = picked;
    admin.accountStatus = "active";
    await admin.save();

    if (admin.tenantAccount) {
      await Tenant.updateOne(
        { _id: admin.tenantAccount },
        {
          isActive: false,
          deactivatedAt: new Date(),
          deactivationReason: "Promoted to admin.",
        }
      );
    }

    await audit(
      req,
      "admin.permissions.updated",
      `Updated ${admin.fullName}'s areas to ${picked.join(", ") || "none"}.`,
      admin.email
    );

    return res.json({
      message: `${admin.fullName}'s admin access was updated.`,
      accountType: "admin",
      admin: shape(admin),
    });
  } catch (err) {
    console.error("[ADMIN USERS UPDATE ERROR]", err);
    return res.status(500).json({ message: "Server error updating the account." });
  }
};
