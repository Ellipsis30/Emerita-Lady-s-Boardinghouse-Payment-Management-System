// ============================================================
// server/config/adminPermissions.js
// ── ADMIN PERMISSION AREAS & ROLE THRESHOLD ─────────────────
//
// One owner account manages admins. Each admin is given a
// checklist of areas; the owner can change it at any time.
//
// Instructor rule: an admin must keep at least 5 areas.
// Fewer than 5 ticked demotes the account to a tenant.
// ============================================================

const AREAS = [
  { key: "tenants",  label: "Tenants",         description: "Tenant records and reservations." },
  { key: "rooms",    label: "Rooms",           description: "Room inventory and room assignments." },
  { key: "billing",  label: "Billing",         description: "Tenant Bills, billing settings, appliance fees, approve/send." },
  { key: "payments", label: "Payments",        description: "Record Payment, transactions, receipts, QR settings." },
  { key: "reports",  label: "Reports",         description: "Financial and operational reports." },
  { key: "audit",    label: "Audit Log",       description: "Read-only activity history." },
  { key: "system",   label: "System Settings", description: "Technical settings, feature flags, external API approval." },
];

const KEYS = AREAS.map((area) => area.key);

// Change this one number to change the demotion rule.
const MIN_ADMIN_PERMISSIONS = 5;

function normalizePermissions(list) {
  const picked = Array.isArray(list) ? list : [];
  return [...new Set(picked.filter((key) => KEYS.includes(key)))];
}

function isAdminPermissions(list) {
  return normalizePermissions(list).length >= MIN_ADMIN_PERMISSIONS;
}

// Maps an admin API path to the area that guards it.
// null means "no mapping" and is denied (fail closed).
const AREA_RULES = [
  ["/api/landlady/tenants", "tenants"],
  ["/api/landlady/units", "rooms"],
  ["/api/landlady/reservations", "tenants"],
  ["/api/landlady/transactions", "payments"],
  ["/api/landlady/manual-payments", "payments"],
  ["/api/landlady/receipts", "payments"],
  ["/api/landlady/payments", "payments"],
  ["/api/landlady/payment-qr", "payments"],
  ["/api/landlady/reports", "reports"],
  ["/api/landlady/audit-log", "audit"],
  ["/api/landlady/calendar", "billing"],
  ["/api/landlady/reminders", "billing"],
  ["/api/landlady/billing", "billing"],
  ["/api/admin/feature-flags", "system"],
  ["/api/admin/env-config", "system"],
  ["/api/developer-approval", "system"],
  ["/api/admin/admins", "users"],
];

// Authenticated but not tied to an area.
const NO_AREA_PATHS = ["/api/landlady/me", "/api/landlady/notifications"];

function areaForPath(url) {
  const path = String(url || "").split("?")[0];
  if (NO_AREA_PATHS.some((prefix) => path === prefix || path.startsWith(prefix + "/"))) return "";
  const rule = AREA_RULES.find(
    ([prefix]) => path === prefix || path.startsWith(prefix + "/")
  );
  return rule ? rule[1] : null;
}

// "users" is owner-only, never a tickable area.
function canAccess(landlady, area) {
  if (!area) return true;
  if (landlady.role === "owner") return true;
  if (area === "users") return false;
  const permissions = landlady.permissions || [];
  // Tenants admins still read the unit list to assign a room.
  if (area === "rooms" && permissions.includes("tenants")) return true;
  return permissions.includes(area);
}

module.exports = {
  AREAS,
  KEYS,
  MIN_ADMIN_PERMISSIONS,
  normalizePermissions,
  isAdminPermissions,
  areaForPath,
  canAccess,
};
