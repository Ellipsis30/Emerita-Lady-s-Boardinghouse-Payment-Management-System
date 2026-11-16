// ============================================================
// client/landlady/js/rooms.js
// ── ROOMS / UNITS ───────────────────────────────────────────
// Lists rooms and lets the owner/admin add, edit, and delete
// them as the boarding house expands. Server rules are the same.
// ============================================================

(function () {
  const API = `${window.APP_CONFIG.API_BASE}/api/landlady/units`;
  const token = localStorage.getItem("landladyToken");

  const state = { units: [], roomTypes: [], statuses: [], editingId: null };

  const $ = (id) => document.getElementById(id);

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function peso(amount) {
    return `₱${Number(amount || 0).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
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
      throw new Error("You do not have access to Rooms.");
    }
    return { res, data };
  }

  function renderRows() {
    const body = $("room-rows");
    body.innerHTML = state.units
      .map((room) => {
        const occupied = room.status === "occupied" || room.currentTenant;
        const tenant = room.currentTenant
          ? `<span>${esc(room.currentTenant.name)}</span>`
          : '<span class="muted">—</span>';

        return `<tr>
          <td>
            <span class="room-name">${esc(room.unitNumber)}</span>
            ${room.description ? `<span class="room-desc">${esc(room.description)}</span>` : ""}
          </td>
          <td><span class="type-tag">${esc(room.roomType)}</span></td>
          <td>${esc(room.floor)}</td>
          <td class="rent">${peso(room.monthlyRent)}</td>
          <td>${esc(room.capacity)}</td>
          <td><span class="status ${esc(room.status)}">${esc(room.status)}</span></td>
          <td>${tenant}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn-action btn-ghost btn-small" data-edit="${esc(room.id)}">Edit</button>
              <button type="button" class="btn-action btn-danger btn-small" data-delete="${esc(room.id)}" ${
                occupied ? 'disabled title="Move the tenant out first"' : ""
              }>Delete</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    body.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => openEdit(btn.dataset.edit));
    });
    body.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => removeRoom(btn.dataset.delete));
    });
  }

  function renderSummary() {
    const count = (status) => state.units.filter((room) => room.status === status).length;
    $("room-summary").innerHTML = `
      <span class="summary-chip"><strong>${state.units.length}</strong> total</span>
      <span class="summary-chip"><strong>${count("available")}</strong> available</span>
      <span class="summary-chip"><strong>${count("occupied")}</strong> occupied</span>
      <span class="summary-chip"><strong>${count("maintenance")}</strong> maintenance</span>
      <span class="summary-chip"><strong>${count("locked")}</strong> locked</span>`;
  }

  function fillSelects() {
    $("room-type").innerHTML = state.roomTypes
      .map((type) => `<option value="${esc(type)}">${esc(type)}</option>`)
      .join("");

    const addStatuses = state.statuses.filter((status) => status !== "occupied");
    $("room-status").innerHTML = addStatuses
      .map((status) => `<option value="${esc(status)}">${esc(status)}</option>`)
      .join("");
  }

  async function loadUnits() {
    const { data } = await request("");
    state.units = data.units || [];
    state.roomTypes = data.roomTypes || ["Single", "Double", "Bedspace", "Deluxe"];
    state.statuses = data.statuses || ["available", "locked", "occupied", "maintenance"];

    fillSelects();
    $("loading").hidden = true;
    $("table-wrap").hidden = state.units.length === 0;
    $("empty-state").hidden = state.units.length !== 0;
    renderRows();
    renderSummary();
  }

  function openModal() {
    $("modal-room").classList.add("show");
  }

  function closeModal() {
    state.editingId = null;
    $("modal-room").classList.remove("show");
    $("room-form").reset();
    $("room-status").disabled = false;
  }

  function openAdd() {
    state.editingId = null;
    $("room-form").reset();
    $("modal-title").textContent = "Add room";
    $("modal-subtitle").textContent = "Create a room for the boarding house.";
    $("room-submit").textContent = "Add room";
    $("room-status").disabled = false;
    fillSelects();
    $("room-floor").value = 1;
    $("room-capacity").value = 1;
    openModal();
  }

  function openEdit(id) {
    const room = state.units.find((item) => item.id === id);
    if (!room) return;

    state.editingId = id;
    $("modal-title").textContent = "Edit room";
    $("modal-subtitle").textContent = `${room.unitNumber} — ${
      room.currentTenant ? `occupied by ${room.currentTenant.name}` : room.status
    }`;
    $("room-submit").textContent = "Save changes";

    $("room-number").value = room.unitNumber;
    $("room-type").value = room.roomType;
    $("room-rent").value = room.monthlyRent;
    $("room-floor").value = room.floor;
    $("room-capacity").value = room.capacity;
    $("room-description").value = room.description || "";

    // Occupied rooms keep their status until the tenant is moved out.
    $("room-status").innerHTML = state.statuses
      .map(
        (status) =>
          `<option value="${esc(status)}" ${status === room.status ? "selected" : ""}>${esc(status)}</option>`
      )
      .join("");
    $("room-status").disabled = Boolean(room.currentTenant);

    openModal();
  }

  async function removeRoom(id) {
    const room = state.units.find((item) => item.id === id);
    if (!room) return;
    if (!window.confirm(`Delete ${room.unitNumber}? This cannot be undone.`)) return;

    hideAlert();
    try {
      const { res, data } = await request(`/${id}`, { method: "DELETE" });
      if (!res.ok) {
        showAlert(data.message || "Could not delete the room.", false);
        return;
      }
      showAlert(data.message || "Room deleted.", true);
      await loadUnits();
    } catch (err) {
      if (err.message) showAlert(err.message, false);
    }
  }

  $("btn-add-room").addEventListener("click", openAdd);

  $("room-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const payload = {
      unitNumber: $("room-number").value.trim(),
      roomType: $("room-type").value,
      monthlyRent: Number($("room-rent").value),
      floor: Number($("room-floor").value),
      capacity: Number($("room-capacity").value),
      status: $("room-status").value,
      description: $("room-description").value.trim(),
    };

    const btn = $("room-submit");
    btn.disabled = true;
    try {
      const editingId = state.editingId;
      const { res, data } = await request(editingId ? `/${editingId}` : "", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        showAlert(data.message || "Could not save the room.", false);
        return;
      }

      closeModal();
      showAlert(data.message || "Room saved.", true);
      await loadUnits();
    } catch (err) {
      if (err.message) showAlert(err.message, false);
    } finally {
      btn.disabled = false;
    }
  });

  $("room-cancel").addEventListener("click", closeModal);
  $("modal-room").addEventListener("click", (e) => {
    if (e.target === $("modal-room")) closeModal();
  });

  if (!token) {
    window.location.replace("login.html");
    return;
  }

  loadUnits().catch((err) => {
    $("loading").hidden = true;
    showAlert(err.message || "Could not load rooms.", false);
  });
})();
