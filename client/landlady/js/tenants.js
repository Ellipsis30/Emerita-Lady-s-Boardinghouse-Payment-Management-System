const API_BASE = window.APP_CONFIG.API_BASE;
const API_URL = `${API_BASE}/api/landlady/tenants`;
const token = localStorage.getItem("landladyToken");
const loading = document.getElementById("loading");
const tableWrap = document.getElementById("table-wrap");
const emptyState = document.getElementById("empty-state");
const alertBox = document.getElementById("alert-box");
let searchTimer;
let latestRequestId = 0;
const tenantById = new Map();

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function toDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function showNotice(message, success) {
  alertBox.textContent = message;
  alertBox.classList.toggle("success", Boolean(success));
  alertBox.hidden = false;
}

function openModal(id) {
  document.getElementById(id).classList.add("show");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("show");
}

function setCellText(cell, value, className) {
  const span = document.createElement("span");
  if (className) span.className = className;
  span.textContent = value;
  cell.append(span);
}

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401 || response.status === 403) {
    localStorage.removeItem("landladyToken");
    window.location.href = "login.html";
    throw new Error("Session expired. Please sign in again.");
  }
  if (!response.ok) {
    const error = new Error(data.message || "Request failed.");
    error.data = data;
    throw error;
  }
  return data;
}

function renderTenants(tenants) {
  const rows = document.getElementById("tenant-rows");
  rows.replaceChildren();
  tenantById.clear();
  document.getElementById("result-count").textContent =
    `${tenants.length} tenant${tenants.length === 1 ? "" : "s"}`;
  tableWrap.hidden = tenants.length === 0;
  emptyState.hidden = tenants.length !== 0;

  for (const tenant of tenants) {
    tenantById.set(String(tenant.id), tenant);

    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    setCellText(nameCell, tenant.name, "tenant-name");
    setCellText(nameCell, tenant.email, "tenant-email");

    const unitCell = document.createElement("td");
    if (tenant.unit) {
      setCellText(unitCell, tenant.unit.unitNumber);
      if (tenant.unit.roomType) setCellText(unitCell, tenant.unit.roomType, "secondary");
    } else {
      unitCell.textContent = "Not assigned";
    }

    const recordCell = document.createElement("td");
    const record = document.createElement("span");
    record.className = `status ${tenant.isActive === false ? "inactive" : "active"}`;
    record.textContent = tenant.isActive === false ? "Deactivated" : "Active";
    recordCell.append(record);

    const statusCell = document.createElement("td");
    const status = document.createElement("span");
    status.className = `status ${tenant.billStatus}`;
    status.textContent = tenant.billStatus === "no-bill" ? "No current bill" : tenant.billStatus;
    statusCell.append(status);

    const dueDateCell = document.createElement("td");
    dueDateCell.textContent = formatDate(tenant.dueDate);

    const amountCell = document.createElement("td");
    amountCell.textContent = tenant.amountDue === null
      ? "—"
      : `₱${Number(tenant.amountDue).toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;

    const actionsCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "row-actions";

    const actionList = [
      ["edit", "Edit", "btn-outline"],
      ["assign", tenant.unit ? "Move unit" : "Assign unit", "btn-outline"],
    ];
    if (tenant.isActive === false) {
      actionList.push(["reactivate", "Reactivate", "btn-green"]);
    } else {
      actionList.push(["deactivate", "Deactivate", "btn-red"]);
    }
    actionList.push(["delete", "Delete", "btn-red"]);

    for (const [action, label, className] of actionList) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `btn-action ${className}`;
      button.dataset.action = action;
      button.dataset.id = tenant.id;
      button.textContent = label;
      actions.append(button);
    }
    actionsCell.append(actions);

    row.append(nameCell, unitCell, recordCell, statusCell, dueDateCell, amountCell, actionsCell);
    rows.append(row);
  }
}

async function loadTenants() {
  if (!token) {
    window.location.href = "login.html";
    return;
  }

  const requestId = ++latestRequestId;
  loading.hidden = false;
  tableWrap.hidden = true;
  emptyState.hidden = true;
  alertBox.hidden = true;

  const params = new URLSearchParams({
    search: document.getElementById("search").value.trim(),
    status: document.getElementById("status-filter").value,
  });

  try {
    const response = await fetch(`${API_URL}?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (requestId !== latestRequestId) return;

    if (response.status === 401 || response.status === 403) {
      localStorage.removeItem("landladyToken");
      window.location.href = "login.html";
      return;
    }
    if (!response.ok) throw new Error(data.message || "Could not load tenant statuses.");
    renderTenants(data.tenants);
  } catch (error) {
    if (requestId !== latestRequestId) return;
    alertBox.textContent = error instanceof TypeError
      ? "Unable to connect to the server. Check that it is running, then try again."
      : error.message || "Could not load tenant statuses. Please try again.";
    alertBox.classList.remove("success");
    alertBox.hidden = false;
  } finally {
    if (requestId === latestRequestId) loading.hidden = true;
  }
}

function openTenantForm(tenant) {
  const isEdit = Boolean(tenant);
  document.getElementById("tenant-form").reset();
  document.getElementById("tenant-form-id").value = isEdit ? tenant.id : "";
  document.getElementById("tenant-form-title").textContent = isEdit ? "Edit tenant" : "Add tenant";
  document.getElementById("tenant-form-sub").textContent = isEdit
    ? `Update the contact details for ${tenant.name}.`
    : "Create a tenant record and share the temporary password.";
  document.getElementById("tenant-form-submit").textContent = isEdit ? "Save changes" : "Create tenant";

  if (isEdit) {
    document.getElementById("tenant-first-name").value = tenant.firstName || "";
    document.getElementById("tenant-last-name").value = tenant.lastName || "";
    document.getElementById("tenant-email").value = tenant.email || "";
    document.getElementById("tenant-phone").value = tenant.phone || "";
  }

  const passwordGroup = document.getElementById("tenant-password-group");
  const passwordInput = document.getElementById("tenant-password");
  passwordGroup.hidden = isEdit;
  passwordInput.required = !isEdit;

  openModal("modal-tenant-form");
}

async function submitTenantForm(event) {
  event.preventDefault();
  const id = document.getElementById("tenant-form-id").value;
  const payload = {
    firstName: document.getElementById("tenant-first-name").value.trim(),
    lastName: document.getElementById("tenant-last-name").value.trim(),
    email: document.getElementById("tenant-email").value.trim(),
    phone: document.getElementById("tenant-phone").value.trim(),
  };

  const button = document.getElementById("tenant-form-submit");
  button.disabled = true;
  try {
    let data;
    if (id) {
      data = await request(`/${id}`, { method: "PATCH", body: payload });
    } else {
      payload.password = document.getElementById("tenant-password").value;
      data = await request("", { method: "POST", body: payload });
    }
    closeModal("modal-tenant-form");
    await loadTenants();
    showNotice(data.message, true);
  } catch (error) {
    showNotice(error.message);
  } finally {
    button.disabled = false;
  }
}

async function openAssignUnit(tenant) {
  document.getElementById("assign-tenant-id").value = tenant.id;
  document.getElementById("assign-tenant-name").textContent = `Tenant: ${tenant.name}`;
  const select = document.getElementById("assign-unit-select");
  select.innerHTML = '<option value="">Loading available units…</option>';
  select.onchange = syncAssignRent;

  const now = new Date();
  const plus6 = new Date(now.getFullYear(), now.getMonth() + 6, now.getDate());
  document.getElementById("assign-start-date").value = toDateInput(now);
  document.getElementById("assign-end-date").value = toDateInput(plus6);
  document.getElementById("assign-rent").value = "";
  document.getElementById("assign-deposit").value = "";

  openModal("modal-assign-unit");

  try {
    const response = await fetch(`${API_BASE}/api/tenant/reservation/units`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const units = await response.json();
    if (!response.ok) throw new Error(units.message || "Could not load available units.");
    if (!Array.isArray(units) || units.length === 0) {
      select.innerHTML = '<option value="">No available units</option>';
      return;
    }

    select.innerHTML = "";
    for (const unit of units) {
      const option = document.createElement("option");
      option.value = unit._id;
      option.dataset.rent = unit.monthlyRent;
      option.textContent = `${unit.unitNumber} - ${unit.roomType} (₱${Number(unit.monthlyRent).toLocaleString()}/mo)`;
      select.append(option);
    }
    syncAssignRent();
  } catch (error) {
    select.innerHTML = '<option value="">Failed to load units</option>';
    showNotice(error.message);
  }
}

function syncAssignRent() {
  const select = document.getElementById("assign-unit-select");
  const option = select.selectedOptions[0];
  const rent = option ? Number(option.dataset.rent) : NaN;
  if (Number.isFinite(rent)) {
    document.getElementById("assign-rent").value = rent;
    document.getElementById("assign-deposit").value = rent;
  }
}

async function submitUnitAssignment(event) {
  event.preventDefault();
  const id = document.getElementById("assign-tenant-id").value;
  const unitId = document.getElementById("assign-unit-select").value;
  const payload = {
    unitId,
    startDate: document.getElementById("assign-start-date").value,
    endDate: document.getElementById("assign-end-date").value,
    monthlyRent: Number(document.getElementById("assign-rent").value),
    deposit: Number(document.getElementById("assign-deposit").value),
  };

  if (!unitId) {
    showNotice("Choose an available unit.");
    return;
  }

  const button = document.getElementById("assign-unit-submit");
  button.disabled = true;
  try {
    const data = await request(`/${id}/unit`, { method: "PUT", body: payload });
    closeModal("modal-assign-unit");
    await loadTenants();
    showNotice(data.message, true);
  } catch (error) {
    showNotice(error.message);
  } finally {
    button.disabled = false;
  }
}

async function deactivateTenant(tenant) {
  const reason = window.prompt(`Deactivate ${tenant.name}? Optional reason:`, "");
  if (reason === null) return;

  try {
    let data;
    try {
      data = await request(`/${tenant.id}/deactivate`, { method: "PATCH", body: { reason } });
    } catch (error) {
      if (!error.data || !error.data.requiresReleaseUnit) throw error;
      const unitText = error.data.unitNumber ? `Unit ${error.data.unitNumber}` : "Their unit";
      if (!window.confirm(`${unitText} is still assigned. End the stay and free the unit?`)) return;
      data = await request(`/${tenant.id}/deactivate`, {
        method: "PATCH",
        body: { reason, releaseUnit: true },
      });
    }
    await loadTenants();
    showNotice(data.warning ? `${data.message} ${data.warning}` : data.message, true);
  } catch (error) {
    showNotice(error.message);
  }
}

async function reactivateTenant(tenant) {
  if (!window.confirm(`Reactivate ${tenant.name}?`)) return;
  try {
    const data = await request(`/${tenant.id}/reactivate`, { method: "PATCH" });
    await loadTenants();
    showNotice(data.message, true);
  } catch (error) {
    showNotice(error.message);
  }
}

async function deleteTenant(tenant) {
  if (!window.confirm(`Permanently delete ${tenant.name}? This cannot be undone.`)) return;

  try {
    let data;
    try {
      data = await request(`/${tenant.id}`, { method: "DELETE" });
    } catch (error) {
      if (!error.data || !error.data.requiresForce) throw error;
      const counts = error.data.counts || {};
      const confirmed = window.confirm(
        `${tenant.name} has ${counts.bills || 0} bill(s) and ${counts.payments || 0} payment(s).\n\n` +
        "Deleting erases that financial history permanently. Delete anyway?"
      );
      if (!confirmed) return;
      data = await request(`/${tenant.id}?force=true`, { method: "DELETE" });
    }
    await loadTenants();
    showNotice(data.message, true);
  } catch (error) {
    showNotice(error.message);
  }
}

document.getElementById("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadTenants, 250);
});
document.getElementById("status-filter").addEventListener("change", loadTenants);

document.getElementById("btn-add-tenant").addEventListener("click", () => openTenantForm());
document.getElementById("tenant-form").addEventListener("submit", submitTenantForm);
document.getElementById("assign-unit-form").addEventListener("submit", submitUnitAssignment);

document.getElementById("tenant-rows").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const tenant = tenantById.get(String(button.dataset.id));
  if (!tenant) return;

  switch (button.dataset.action) {
    case "edit": openTenantForm(tenant); break;
    case "assign": openAssignUnit(tenant); break;
    case "deactivate": deactivateTenant(tenant); break;
    case "reactivate": reactivateTenant(tenant); break;
    case "delete": deleteTenant(tenant); break;
  }
});

for (const button of document.querySelectorAll("[data-close-modal]")) {
  button.addEventListener("click", () => closeModal(button.dataset.closeModal));
}
for (const overlay of document.querySelectorAll(".modal-overlay")) {
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) overlay.classList.remove("show");
  });
}

(function bindLogout() {
  const _lb = document.getElementById('btn-logout');
  if (_lb && !_lb.dataset.bound) {
    _lb.dataset.bound = 'true';
    _lb.addEventListener('click', () => {
      const confirmed = window.confirm("Are you sure you want to log out?");
      if (!confirmed) return;

      localStorage.removeItem("landladyToken");
      window.location.href = "login.html";
    });
  } else if (!_lb) {
    setTimeout(bindLogout, 200);
  }
})();

loadTenants();
