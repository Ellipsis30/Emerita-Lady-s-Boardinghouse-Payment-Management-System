// ============================================================
// client/landlady/js/users.js
// ── USER MANAGEMENT (owner only) ────────────────────────────
// Lists admin accounts, creates admins/tenants, and edits the
// permission checklist. The server enforces the same rules.
// ============================================================

(function () {
  const API = `${window.APP_CONFIG.API_BASE}/api/admin/admins`;
  const token = localStorage.getItem("landladyToken");

  const state = { areas: [], min: 5, admins: [], editingId: null };

  const $ = (id) => document.getElementById(id);

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showAlert(message, ok) {
    const box = $("alert-box");
    box.textContent = message;
    box.className = ok ? "alert success" : "alert";
    box.hidden = false;
  }

  function hideAlert() {
    $("alert-box").hidden = true;
  }

  async function request(path, options) {
    const res = await fetch(`${API}${path || ""}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options && options.headers),
      },
    });

    let data = {};
    try {
      data = await res.json();
    } catch (err) {
      data = {};
    }

    if (res.status === 401) {
      window.location.replace("login.html");
      throw new Error("Session expired.");
    }
    if (res.status === 403) {
      window.location.replace("dashboard.html");
      throw new Error("You do not have access to User Management.");
    }
    return { res, data };
  }

  function checkedKeys(container) {
    return [...container.querySelectorAll("input[type=checkbox]:checked")].map((el) => el.value);
  }

  function rolePreview(container, count) {
    const isAdmin = count >= state.min;
    container.className = `role-preview ${isAdmin ? "admin" : "tenant"}`;
    container.textContent = isAdmin
      ? `Admin — ${count} of ${state.areas.length} areas ticked`
      : `Tenant — ${count} of ${state.areas.length} areas ticked (an admin needs ${state.min})`;
  }

  function renderChecklist(container, selected, onInput) {
    const picked = Array.isArray(selected) ? selected : [];
    container.innerHTML = state.areas
      .map(
        (area) => `
        <div class="check-item">
          <input type="checkbox" id="${container.id}-${area.key}" value="${area.key}" ${
            picked.includes(area.key) ? "checked" : ""
          } />
          <label for="${container.id}-${area.key}">${esc(area.label)}
            <small>${esc(area.description)}</small>
          </label>
        </div>`
      )
      .join("");
    container.querySelectorAll("input[type=checkbox]").forEach((el) => {
      el.addEventListener("change", () => onInput(checkedKeys(container)));
    });
    onInput(picked);
  }

  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  }

  function areaLabel(key) {
    const area = state.areas.find((item) => item.key === key);
    return area ? area.label : key;
  }

  function renderRows() {
    const body = $("admin-rows");
    body.innerHTML = state.admins
      .map((admin) => {
        const isOwner = admin.role === "owner";
        const roleClass = isOwner ? "owner" : admin.isAdmin ? "admin" : "tenant";
        const roleLabel = isOwner ? "Owner" : admin.isAdmin ? "Admin" : "Tenant";
        const areas = isOwner
          ? '<span class="area-tag">All areas</span>'
          : admin.permissions.length
          ? admin.permissions.map((key) => `<span class="area-tag">${esc(areaLabel(key))}</span>`).join("")
          : '<span class="area-tag none">None</span>';
        const action = isOwner
          ? '<span class="admin-email">Owner account</span>'
          : `<div class="row-actions">
              <button type="button" class="btn-action btn-ghost btn-small" data-edit="${esc(admin.id)}">Edit areas</button>
              ${
                admin.isAdmin
                  ? `<button type="button" class="btn-action btn-small ${
                      admin.accountStatus === "active" ? "btn-danger" : "btn-ghost"
                    }" data-status-id="${esc(admin.id)}" data-status="${
                      admin.accountStatus === "active" ? "inactive" : "active"
                    }" data-name="${esc(admin.fullName)}">${
                      admin.accountStatus === "active" ? "Disable" : "Enable"
                    }</button>`
                  : ""
              }
            </div>`;

        const statusLabel = isOwner || admin.isAdmin ? admin.accountStatus : "demoted";

        return `<tr>
          <td>
            <div class="account-cell">
              <span class="avatar" aria-hidden="true">${esc(initials(admin.fullName))}</span>
              <div>
                <span class="admin-name">${esc(admin.fullName)}</span>
                <span class="admin-email">${esc(admin.email)}</span>
              </div>
            </div>
          </td>
          <td><span class="role-badge ${roleClass}">${roleLabel}</span></td>
          <td><div class="area-tags">${areas}</div></td>
          <td><span class="status ${admin.accountStatus === "active" ? "active" : "inactive"}">${esc(
          statusLabel
        )}</span></td>
          <td>${action}</td>
        </tr>`;
      })
      .join("");

    body.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => openEdit(btn.dataset.edit));
    });

    body.querySelectorAll("[data-status-id]").forEach((btn) => {
      btn.addEventListener("click", () =>
        toggleStatus(btn.dataset.statusId, btn.dataset.status, btn.dataset.name)
      );
    });
  }

  async function toggleStatus(id, accountStatus, name) {
    if (
      accountStatus === "inactive" &&
      !window.confirm(`Disable ${name}? They will be signed out and cannot log in until you enable them again.`)
    ) {
      return;
    }
    hideAlert();
    try {
      const { res, data } = await request(`/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ accountStatus }),
      });
      if (!res.ok) {
        showAlert(data.message || "Could not update the account status.", false);
        return;
      }
      showAlert(data.message || "Account status updated.", true);
      await loadAdmins();
    } catch (err) {
      if (err.message) showAlert(err.message, false);
    }
  }

  function renderSummary() {
    const owners = state.admins.filter((admin) => admin.role === "owner").length;
    const admins = state.admins.filter((admin) => admin.role !== "owner" && admin.isAdmin).length;
    const tenants = state.admins.filter((admin) => admin.role !== "owner" && !admin.isAdmin).length;
    $("account-summary").innerHTML = `
      <span class="summary-chip"><strong>${state.admins.length}</strong> total</span>
      <span class="summary-chip"><strong>${owners}</strong> owner</span>
      <span class="summary-chip"><strong>${admins}</strong> admin</span>
      <span class="summary-chip"><strong>${tenants}</strong> demoted</span>`;
  }

  async function loadAdmins() {
    const { data } = await request("");
    state.areas = data.areas || [];
    state.min = data.minPermissions || 5;
    state.admins = data.admins || [];

    renderChecklist($("add-checklist"), state.areas.map((area) => area.key), (picked) =>
      rolePreview($("add-role-preview"), picked.length)
    );

    $("loading").hidden = true;
    $("table-wrap").hidden = state.admins.length === 0;
    $("empty-state").hidden = state.admins.length !== 0;
    renderRows();
    renderSummary();
  }

  function openEdit(id) {
    const admin = state.admins.find((item) => item.id === id);
    if (!admin) return;
    state.editingId = id;
    $("modal-admin-name").textContent = `${admin.fullName} — ${admin.email}`;
    renderChecklist($("edit-checklist"), admin.permissions, (picked) =>
      rolePreview($("edit-role-preview"), picked.length)
    );
    $("modal-areas").classList.add("show");
  }

  function closeEdit() {
    state.editingId = null;
    $("modal-areas").classList.remove("show");
  }

  async function saveAreas(id, permissions, confirmDemotion) {
    return request(`/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ permissions, confirmDemotion: Boolean(confirmDemotion) }),
    });
  }

  $("add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const permissions = checkedKeys($("add-checklist"));
    const payload = {
      fullName: $("add-name").value.trim(),
      email: $("add-email").value.trim(),
      password: $("add-password").value,
      permissions,
    };

    const btn = $("add-submit");
    btn.disabled = true;
    try {
      const { data } = await request("", { method: "POST", body: JSON.stringify(payload) });
      showAlert(data.message || "Account created.", true);
      e.target.reset();
      renderChecklist($("add-checklist"), state.areas.map((area) => area.key), (picked) =>
        rolePreview($("add-role-preview"), picked.length)
      );
      await loadAdmins();
    } catch (err) {
      if (err.message) showAlert(err.message, false);
    } finally {
      btn.disabled = false;
    }
  });

  $("areas-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.editingId) return;

    const id = state.editingId;
    const permissions = checkedKeys($("edit-checklist"));
    const btn = $("edit-submit");
    btn.disabled = true;

    try {
      let result = await saveAreas(id, permissions, false);

      if (result.res.status === 409 && result.data.code === "DEMOTION_CONFIRM_REQUIRED") {
        const ok = window.confirm(result.data.message);
        if (!ok) return;
        result = await saveAreas(id, permissions, true);
      }

      if (!result.res.ok) {
        showAlert(result.data.message || "Could not update the account.", false);
        return;
      }

      closeEdit();
      showAlert(result.data.message || "Areas updated.", true);
      await loadAdmins();
    } catch (err) {
      if (err.message) showAlert(err.message, false);
    } finally {
      btn.disabled = false;
    }
  });

  $("edit-cancel").addEventListener("click", closeEdit);
  $("modal-areas").addEventListener("click", (e) => {
    if (e.target === $("modal-areas")) closeEdit();
  });

  if (!token) {
    window.location.replace("login.html");
    return;
  }

  loadAdmins().catch((err) => {
    $("loading").hidden = true;
    showAlert(err.message || "Could not load admin accounts.", false);
  });
})();
