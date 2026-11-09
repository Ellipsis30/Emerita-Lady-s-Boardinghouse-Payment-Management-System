const token = localStorage.getItem("landladyToken");
    if (!token) {
      window.location.href = "login.html";
    }

    const API_BASE = window.APP_CONFIG.API_BASE;
    const API_CALENDAR = `${API_BASE}/api/landlady/calendar`;
    const API_REMINDERS = `${API_BASE}/api/landlady/reminders`;
    const API_TENANTS = `${API_BASE}/api/landlady/tenants`;
    const API_RESERVATIONS = `${API_BASE}/api/landlady/reservations`;
    const API_TRANSACTIONS = `${API_BASE}/api/landlady/transactions`;
    const API_MANUAL_PAYMENTS = `${API_BASE}/api/landlady/manual-payments`;
    const API_RECEIPTS = `${API_BASE}/api/landlady/receipts`;

    function showAlert(msg, isSuccess = false) {
      const box = document.getElementById("alert-box");
      box.className = `alert ${isSuccess ? "alert-success" : "alert-error"}`;
      box.hidden = false;
      box.textContent = msg;
      setTimeout(() => { box.hidden = true; }, 4000);
    }

    function closeModal(modalId) {
      document.getElementById(modalId).classList.remove("show");
    }

    function escapeHtml(val) {
      return String(val || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function formatPeso(num) {
      return `₱${Number(num || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function formatDate(val) {
      if (!val) return "—";
      return new Date(val).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
    }

    // ── Tab Switching ──────────────────────────────────────────────────────────
    function switchDashboardTab(tabName) {
      const tabs = ["calendar", "reminders", "records", "reservations", "transactions", "manual-payment"];
      tabs.forEach(t => {
        const sec = document.getElementById(`section-${t}`);
        const btn = document.getElementById(`tab-${t}`);
        if (sec) sec.style.display = (t === tabName) ? "block" : "none";
        if (btn) btn.classList.toggle("active", t === tabName);
      });

      if (tabName === "reminders") loadRemindersData();
      if (tabName === "records") loadTenantRecords();
      if (tabName === "reservations") loadReservationsData();
      if (tabName === "transactions") loadTransactionsData();
      if (tabName === "manual-payment") initManualPaymentTab();
    }

    // ── L-016: Payment Reminders ──────────────────────────────────────────────
    async function loadRemindersData() {
      const tbody = document.getElementById("reminders-table-body");
      try {
        const res = await fetch(`${API_REMINDERS}/unpaid`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 401) { window.location.href = "login.html"; return; }
        const data = await res.json();
        const list = data.tenants || [];
        document.getElementById("badge-unpaid").textContent = list.length;

        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px;">🎉 All tenants are up to date! No unpaid bills.</td></tr>';
        } else {
          tbody.innerHTML = list.map(t => `
            <tr>
              <td><strong>${escapeHtml(t.name)}</strong></td>
              <td>${escapeHtml(t.email || "No email")}</td>
              <td><span class="status-pill unpaid">${t.unpaidBills} unpaid</span></td>
              <td><strong>${formatPeso(t.totalDue)}</strong></td>
              <td>${formatDate(t.earliestDueDate)} ${t.overdue ? '<span style="color:var(--red);font-weight:700;">(Overdue)</span>' : ''}</td>
              <td>${t.canRemind ? '<span style="color:var(--green);font-weight:600;">✓ Ready</span>' : `<span style="color:var(--muted);">Cooldown (${data.cooldownHours}h)</span>`}</td>
              <td>
                <button class="btn-action btn-teal" ${!t.canRemind ? 'disabled' : ''} onclick="sendSingleReminder('${t.id}', '${escapeHtml(t.name)}')">
                  ✉️ Send Reminder
                </button>
              </td>
            </tr>
          `).join("");
        }

        // Load sent history
        loadRemindersHistory();
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--red);padding:20px;">Error loading unpaid list: ${escapeHtml(err.message)}</td></tr>`;
      }
    }

    async function loadRemindersHistory() {
      const tbody = document.getElementById("reminders-history-body");
      try {
        const res = await fetch(`${API_REMINDERS}/history?limit=10`, { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        const items = data.reminders || [];
        if (items.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No sent reminder history yet.</td></tr>';
          return;
        }
        tbody.innerHTML = items.map(r => `
          <tr>
            <td>${formatDate(r.sentAt)}</td>
            <td><strong>${escapeHtml(r.tenant?.name || "Tenant")}</strong><br><small style="color:var(--muted);">${escapeHtml(r.tenant?.email || "")}</small></td>
            <td>${escapeHtml(r.title)}</td>
            <td style="max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.message)}</td>
            <td>${r.billCount} bills</td>
            <td>${r.readByTenant ? '<span style="color:var(--green);">Read</span>' : '<span style="color:var(--muted);">Unread</span>'}</td>
          </tr>
        `).join("");
      } catch (e) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);">Could not load history.</td></tr>';
      }
    }

    async function sendSingleReminder(tenantId, tenantName) {
      const note = window.prompt(`Send payment reminder email to ${tenantName}?\nOptional note (or leave blank):`, "");
      if (note === null) return;

      try {
        const res = await fetch(`${API_REMINDERS}/send/${tenantId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ note })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to send reminder");
        showAlert(`✓ Reminder sent to ${tenantName}!`, true);
        loadRemindersData();
      } catch (err) {
        showAlert(err.message);
      }
    }

    async function sendAllReminders() {
      const confirmed = window.confirm("Send payment reminder emails to ALL tenants with unpaid bills?");
      if (!confirmed) return;

      const btn = document.getElementById("btn-send-all-reminders");
      btn.disabled = true;
      btn.textContent = "Sending…";
      try {
        const res = await fetch(`${API_REMINDERS}/send-all`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({})
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to broadcast reminders");
        showAlert(`✓ ${data.message}`, true);
        loadRemindersData();
      } catch (err) {
        showAlert(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "📢 Send Reminder to All";
      }
    }

    // ── L-017: Tenant Records & Units ──────────────────────────────────────────
    async function loadTenantRecords() {
      const tbody = document.getElementById("tenant-records-body");
      try {
        const res = await fetch(API_TENANTS, { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        const list = data.tenants || [];

        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">No tenant records found.</td></tr>';
          return;
        }

        tbody.innerHTML = list.map(t => `
          <tr>
            <td><strong>${escapeHtml(t.name)}</strong></td>
            <td>${escapeHtml(t.email)}<br><small style="color:var(--muted);">${escapeHtml(t.phone || "No phone")}</small></td>
            <td>${t.unit ? `<strong style="color:var(--teal);">${escapeHtml(t.unit.unitNumber)}</strong> <small>(${escapeHtml(t.unit.roomType || "")})</small>` : '<span style="color:var(--muted);">Not assigned</span>'}</td>
            <td>${t.isActive !== false ? '<span class="status-pill approved">Active</span>' : '<span class="status-pill rejected">Deactivated</span>'}</td>
            <td><span class="status-pill ${t.billStatus}">${escapeHtml(t.billStatus)}</span></td>
            <td>
              <button class="btn-action btn-outline" onclick="viewTenantHistory('${t.id}')">👁️ View History</button>
              <button class="btn-action btn-teal" onclick="openAssignUnitModal('${t.id}', '${escapeHtml(t.name)}')">🚪 Assign Unit</button>
            </td>
          </tr>
        `).join("");
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--red);padding:20px;">Error: ${escapeHtml(err.message)}</td></tr>`;
      }
    }

    async function viewTenantHistory(tenantId) {
      const modal = document.getElementById("modal-tenant-details");
      const infoBox = document.getElementById("mdl-tenant-info");
      const leaseTbody = document.getElementById("mdl-tenant-leases");
      const payTbody = document.getElementById("mdl-tenant-payments");

      modal.classList.add("show");
      infoBox.innerHTML = "Loading record details…";
      leaseTbody.innerHTML = '<tr><td colspan="4">Loading…</td></tr>';
      payTbody.innerHTML = '<tr><td colspan="4">Loading…</td></tr>';

      try {
        const res = await fetch(`${API_TENANTS}/${tenantId}`, { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        const t = data.tenant || {};
        document.getElementById("mdl-tenant-name").textContent = t.name || "Tenant Details";
        document.getElementById("mdl-tenant-sub").textContent = `${t.email} • ${t.phone || "No phone registered"}`;

        infoBox.innerHTML = `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div><strong>Registered:</strong> ${formatDate(t.registeredAt)}</div>
            <div><strong>Record Status:</strong> ${t.isActive ? '<span style="color:var(--green);font-weight:700;">Active</span>' : '<span style="color:var(--red);font-weight:700;">Deactivated</span>'}</div>
            <div><strong>Current Room:</strong> ${data.currentUnit ? `${data.currentUnit.unitNumber} (${data.currentUnit.roomType})` : 'None assigned'}</div>
            <div><strong>Current Rent:</strong> ${data.currentUnit ? formatPeso(data.currentUnit.monthlyRent) : '—'}</div>
          </div>
        `;

        const leases = data.stayHistory || [];
        leaseTbody.innerHTML = leases.length ? leases.map(l => `
          <tr>
            <td><strong>${escapeHtml(l.unit?.unitNumber || "—")}</strong></td>
            <td>${formatDate(l.startDate)} → ${formatDate(l.endDate)}</td>
            <td>${formatPeso(l.monthlyRent)}</td>
            <td><span class="status-pill ${l.status}">${l.status}</span></td>
          </tr>
        `).join("") : '<tr><td colspan="4" style="text-align:center;color:var(--muted);">No lease records found.</td></tr>';

        const payments = data.payments || [];
        payTbody.innerHTML = payments.length ? payments.map(p => `
          <tr>
            <td><code>${escapeHtml(p.referenceNumber)}</code></td>
            <td>${escapeHtml(p.type)} (${escapeHtml(p.method)})</td>
            <td><strong>${formatPeso(p.amount)}</strong></td>
            <td><span class="status-pill ${p.status}">${p.status}</span></td>
          </tr>
        `).join("") : '<tr><td colspan="4" style="text-align:center;color:var(--muted);">No payment records found.</td></tr>';
      } catch (err) {
        infoBox.innerHTML = `<span style="color:var(--red);">Error loading record: ${escapeHtml(err.message)}</span>`;
      }
    }

    async function openAssignUnitModal(tenantId, tenantName) {
      document.getElementById("assign-tenant-id").value = tenantId;
      document.getElementById("assign-tenant-name").textContent = `Tenant: ${tenantName}`;
      const select = document.getElementById("assign-unit-select");
      select.innerHTML = '<option value="">Loading available rooms…</option>';

      const modal = document.getElementById("modal-assign-unit");
      modal.classList.add("show");

      try {
        const res = await fetch(`${API_BASE}/api/tenant/reservation/units`, { headers: { Authorization: `Bearer ${token}` } });
        const units = await res.json();
        if (Array.isArray(units) && units.length > 0) {
          select.innerHTML = units.map(u => `<option value="${u._id}" data-rent="${u.monthlyRent}">${u.unitNumber} - ${u.roomType} (${formatPeso(u.monthlyRent)}/mo)</option>`).join("");
          const defRent = units[0].monthlyRent || 1800;
          document.getElementById("assign-rent").value = defRent;
          document.getElementById("assign-deposit").value = defRent;
        } else {
          select.innerHTML = '<option value="">No available rooms to assign</option>';
        }

        // Set default dates: today to +6 months
        const now = new Date();
        const plus6 = new Date();
        plus6.setMonth(plus6.getMonth() + 6);
        document.getElementById("assign-start-date").value = now.toISOString().slice(0, 10);
        document.getElementById("assign-end-date").value = plus6.toISOString().slice(0, 10);
      } catch (e) {
        select.innerHTML = '<option value="">Failed to load units</option>';
      }
    }

    async function submitUnitAssignment() {
      const tenantId = document.getElementById("assign-tenant-id").value;
      const unitId = document.getElementById("assign-unit-select").value;
      const startDate = document.getElementById("assign-start-date").value;
      const endDate = document.getElementById("assign-end-date").value;
      const monthlyRent = Number(document.getElementById("assign-rent").value);
      const deposit = Number(document.getElementById("assign-deposit").value);

      if (!unitId) { alert("Please select a room unit."); return; }
      if (!endDate) { alert("Please select a lease end date."); return; }

      try {
        const res = await fetch(`${API_TENANTS}/${tenantId}/unit`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ unitId, startDate, endDate, monthlyRent, deposit })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to assign unit.");
        showAlert(`✓ ${data.message}`, true);
        closeModal("modal-assign-unit");
        loadTenantRecords();
      } catch (err) {
        alert(err.message);
      }
    }

    // ── L-018: Room Reservations ──────────────────────────────────────────────
    async function loadReservationsData() {
      const tbody = document.getElementById("reservations-table-body");
      const statusFilter = document.getElementById("resv-filter-status").value;

      try {
        const res = await fetch(`${API_RESERVATIONS}?status=${statusFilter}`, { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        const list = data.reservations || [];
        const pendingCount = (data.counts && data.counts.pending) ? data.counts.pending : 0;
        document.getElementById("badge-resv-pending").textContent = pendingCount;

        if (list.length === 0) {
          tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:24px;">No reservations found matching this filter.</td></tr>';
          return;
        }

        tbody.innerHTML = list.map(r => `
          <tr>
            <td><code>${escapeHtml(r.referenceNumber)}</code></td>
            <td><strong>${escapeHtml(r.tenant?.name || "Tenant")}</strong><br><small style="color:var(--muted);">${escapeHtml(r.tenant?.email || "")}</small></td>
            <td><strong>${escapeHtml(r.unit?.unitNumber || "Not linked")}</strong> <small>(${escapeHtml(r.unit?.roomType || "")})</small></td>
            <td><strong>${formatPeso(r.amount)}</strong></td>
            <td>${formatDate(r.createdAt)}</td>
            <td><span class="status-pill ${r.status}">${r.status}</span></td>
            <td>
              ${r.status === 'pending' ? `
                <button class="btn-action btn-green" onclick="openReservationActionModal('${r.id}', 'approve', '${escapeHtml(r.referenceNumber)}')">✓ Approve</button>
                <button class="btn-action btn-red" onclick="openReservationActionModal('${r.id}', 'reject', '${escapeHtml(r.referenceNumber)}')">✕ Reject</button>
              ` : r.status === 'approved' ? `
                <button class="btn-action btn-outline" onclick="openReservationActionModal('${r.id}', 'release', '${escapeHtml(r.referenceNumber)}')">🔓 Release Holding Fee</button>
              ` : '<span style="color:var(--muted);font-size:12px;">Completed</span>'}
            </td>
          </tr>
        `).join("");
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--red);padding:20px;">Error loading reservations: ${escapeHtml(err.message)}</td></tr>`;
      }
    }

    function openReservationActionModal(id, action, ref) {
      document.getElementById("resv-action-id").value = id;
      document.getElementById("resv-action-type").value = action;
      document.getElementById("resv-action-sub").textContent = `Reservation Ref: ${ref}`;
      document.getElementById("resv-action-note").value = "";

      const titleMap = {
        approve: "Approve Reservation (Lock Unit For Lease)",
        reject: "Reject Reservation (Unlock Unit)",
        release: "Release Holding Fee (Unlock Unit)"
      };
      document.getElementById("resv-action-title").textContent = titleMap[action] || "Review Reservation";
      document.getElementById("modal-resv-action").classList.add("show");
    }

    async function submitReservationAction() {
      const id = document.getElementById("resv-action-id").value;
      const action = document.getElementById("resv-action-type").value;
      const note = document.getElementById("resv-action-note").value.trim();

      try {
        const res = await fetch(`${API_RESERVATIONS}/${id}/${action}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ note })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || `Failed to ${action} reservation.`);
        showAlert(`✓ ${data.message}`, true);
        closeModal("modal-resv-action");
        loadReservationsData();
      } catch (err) {
        alert(err.message);
      }
    }

    // ── Original Calendar Logic ───────────────────────────────────────────────
    const monthCursor = new Date();
    let dueDates = [];
    let selectedDate = null;

    function dateKey(date) {
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
    }

    let googleCalendarActive = true;

    function toggleGoogleCalendarEmbed() {
      const wrapper = document.getElementById("gcal-embed-wrapper");
      const btn = document.getElementById("btn-toggle-gcal-embed");
      if (wrapper.style.display === "none") {
        wrapper.style.display = "block";
        btn.textContent = "✖ Hide Google Calendar View";
      } else {
        wrapper.style.display = "none";
        btn.textContent = "📅 Toggle Google Calendar View";
      }
    }

    function updateGoogleCalendarUI(isEnabled, calendarId) {
      googleCalendarActive = isEnabled;
      const statusBadge = document.getElementById("gcal-status-badge");
      const frameContainer = document.getElementById("gcal-embed-frame-container");
      const warningBox = document.getElementById("gcal-disabled-warning");
      const calendarFrame = document.getElementById("gcal-iframe");
      const calendarLink = document.getElementById("gcal-open-link");
      const calendarIdLabel = document.getElementById("gcal-calendar-id-label");

      // Build embed/open URL from the registered Calendar ID
      const gcalEmbedUrl = calendarId
        ? `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(calendarId)}&ctz=Asia%2FManila`
        : "https://calendar.google.com/calendar/embed?src=en.philippines%23holiday%40group.v.calendar.google.com&ctz=Asia%2FManila";
      const gcalOpenUrl = calendarId
        ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(calendarId)}`
        : "https://calendar.google.com";

      if (isEnabled) {
        if (statusBadge) {
          statusBadge.textContent = "Active (External API)";
          statusBadge.style.background = "#eaf7f0";
          statusBadge.style.color = "var(--green)";
        }
        if (calendarIdLabel) {
          calendarIdLabel.textContent = calendarId || "(Calendar ID not configured)";
          calendarIdLabel.style.display = "block";
        }
        if (calendarFrame && calendarFrame.getAttribute("src") !== gcalEmbedUrl) {
          calendarFrame.src = gcalEmbedUrl;
        }
        if (calendarLink) {
          calendarLink.href = gcalOpenUrl;
          calendarLink.style.display = "inline-flex";
        }
        if (frameContainer) frameContainer.style.display = "block";
        if (warningBox) warningBox.style.display = "none";
      } else {
        if (statusBadge) {
          statusBadge.textContent = "Kill Switch Active (Disabled)";
          statusBadge.style.background = "#fff1f1";
          statusBadge.style.color = "var(--red)";
        }
        if (calendarIdLabel) calendarIdLabel.style.display = "none";
        if (calendarFrame) calendarFrame.src = "about:blank";
        if (calendarLink) calendarLink.style.display = "none";
        if (frameContainer) frameContainer.style.display = "none";
        if (warningBox) warningBox.style.display = "block";
      }
    }

    async function syncBillToGoogleCalendar(billingId) {
      if (!googleCalendarActive) {
        showAlert("Google Calendar External API is currently disabled via technical settings.");
        return;
      }
      const btn = document.querySelector(`[data-sync-bill="${billingId}"]`);
      const origHTML = btn ? btn.innerHTML : "";
      try {
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = "⏳ Syncing…";
        }

        const res = await fetch(`${API_CALENDAR}/sync-one`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ billingId }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to sync to Google Calendar.");

        if (data.mode === "pending_credentials") {
          showAlert("ℹ️ " + data.message);
          if (btn) { btn.disabled = false; btn.innerHTML = origHTML; }
          return;
        }

        if (btn) {
          btn.innerHTML = "✅ Synced";
          btn.style.background = "#dcfce7";
          btn.style.color = "#166534";
          btn.style.border = "1px solid #bbf7d0";
          setTimeout(() => {
            btn.disabled = false;
            btn.innerHTML = "🔄 Sync";
            btn.style.background = "";
            btn.style.color = "";
            btn.style.border = "";
          }, 3000);
        }
        showAlert(data.message || "Synced to Google Calendar.", true);
      } catch (err) {
        showAlert(err.message);
        if (btn) { btn.disabled = false; btn.innerHTML = origHTML; }
      }
    }
    async function syncAllToGoogleCalendar() {
      if (!googleCalendarActive) {
        showAlert("Google Calendar External API is currently disabled via technical settings.");
        return;
      }
      const btn = document.getElementById("btn-sync-all-gcal");
      const origText = btn ? btn.innerHTML : "";
      try {
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = "⏳ Syncing with Google API...";
        }

        const year = monthCursor.getUTCFullYear();
        const month = monthCursor.getUTCMonth() + 1;

        const res = await fetch(`${API_CALENDAR}/sync-all`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ year, month }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to sync to Google Calendar.");

        if (data.mode === "pending_credentials") {
          showAlert(`ℹ️ ${data.message}`);
        } else {
          showAlert(data.message, true);
        }
      } catch (err) {
        showAlert(err.message);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = origText;
        }
      }
    }

    async function loadCalendar() {
      const year = monthCursor.getUTCFullYear();
      const month = monthCursor.getUTCMonth() + 1;
      document.getElementById("month-label").textContent = monthCursor.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
      document.getElementById("calendar-grid").innerHTML = '<div class="loading">Loading dates…</div>';
      document.getElementById("day-detail").innerHTML = '<div class="loading">Loading tenant statuses…</div>';
      try {
        const response = await fetch(`${API_CALENDAR}?year=${year}&month=${month}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not load the rent calendar.");
        dueDates = data.dueDates || [];

        // Check Google Calendar kill switch status and pass registered Calendar ID
        updateGoogleCalendarUI(data.googleCalendarEnabled !== false, data.googleCalendarId || null);

        selectedDate = selectedDate && selectedDate.startsWith(`${year}-${String(month).padStart(2, "0")}`)
          ? selectedDate
          : dateKey(new Date(Date.UTC(year, month - 1, 1)));
        renderCalendar(year, month);
        renderSelectedDate();
      } catch (error) {
        showAlert(error.message || "Could not connect to the server.");
        document.getElementById("calendar-grid").innerHTML = "";
        document.getElementById("day-detail").innerHTML = '<div class="empty">Calendar data is unavailable.</div>';
      }
    }

    function renderCalendar(year, month) {
      const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const byDate = new Map();
      dueDates.forEach((item) => {
        const key = dateKey(new Date(item.dueDate));
        if (!byDate.has(key)) byDate.set(key, []);
        byDate.get(key).push(item);
      });
      let html = "";
      for (let slot = 0; slot < firstWeekday; slot += 1) html += '<button class="day-cell" disabled aria-hidden="true"></button>';
      for (let day = 1; day <= daysInMonth; day += 1) {
        const key = dateKey(new Date(Date.UTC(year, month - 1, day)));
        const items = byDate.get(key) || [];
        const markers = items.map((item) => `<i class="marker ${item.status}" aria-hidden="true"></i>`).join("");
        const dueLabel = items.length ? `${items.length} due` : "";
        html += `<button class="day-cell ${key === selectedDate ? "selected" : ""}" data-date="${key}" type="button" aria-label="${key}${items.length ? `, ${items.length} tenants due` : ""}" aria-pressed="${key === selectedDate}"><span class="day-number">${day}</span><span class="day-count">${dueLabel}</span><span class="day-markers">${markers}</span></button>`;
      }
      document.getElementById("calendar-grid").innerHTML = html;
    }

    function renderSelectedDate() {
      const selected = new Date(`${selectedDate}T00:00:00Z`);
      const items = dueDates.filter((item) => dateKey(new Date(item.dueDate)) === selectedDate);
      const heading = selected.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
      const content = items.length ? items.map((item) => {
        const tenant = item.tenant || {};
        const tenantName = [tenant.firstName, tenant.lastName].filter(Boolean).join(" ") || "Tenant";
        const amount = Number(item.amountDue || 0).toLocaleString("en-PH", { style: "currency", currency: "PHP" });
        return `
          <div class="tenant-row">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
              <div>
                <div class="tenant-name">${escapeHtml(tenantName)}</div>
                <div class="tenant-meta"><span>${amount}</span><span class="status ${item.status}">${item.status}</span></div>
              </div>
              <button class="btn-action btn-outline" data-sync-bill="${item.billingId}" style="font-size:11px;padding:4px 8px;" onclick="syncBillToGoogleCalendar('${item.billingId}')" title="Sync this bill directly to Google Calendar">
                🔄 Sync
              </button>
            </div>
          </div>
        `;
      }).join("") : '<div class="empty">No tenants are due on this date.</div>';
      document.getElementById("day-detail").innerHTML = `<div class="detail-date">${heading}</div><div class="detail-count">${items.length} tenant${items.length === 1 ? "" : "s"} due</div>${content}`;
    }

    document.getElementById("calendar-grid").addEventListener("click", (event) => {
      const button = event.target.closest("[data-date]");
      if (!button) return;
      selectedDate = button.dataset.date;
      renderCalendar(monthCursor.getUTCFullYear(), monthCursor.getUTCMonth() + 1);
      renderSelectedDate();
    });
    document.getElementById("previous-month").addEventListener("click", () => {
      monthCursor.setUTCMonth(monthCursor.getUTCMonth() - 1);
      selectedDate = null;
      loadCalendar();
    });
    document.getElementById("next-month").addEventListener("click", () => {
      monthCursor.setUTCMonth(monthCursor.getUTCMonth() + 1);
      selectedDate = null;
      loadCalendar();
    });


    // ── L-010: Transactions Overview & Receipts ────────────────────────────────
    let cachedTransactions = [];

    async function loadTransactionsData() {
      const tbody = document.getElementById("transactions-table-body");
      const type = document.getElementById("filter-tx-type").value;
      const method = document.getElementById("filter-tx-method").value;
      const month = document.getElementById("filter-tx-month").value;

      try {
        const query = new URLSearchParams({ type, method, month, limit: 50 });
        const res = await fetch(`${API_TRANSACTIONS}?${query.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status === 401) { window.location.href = "login.html"; return; }
        const data = await res.json();

        cachedTransactions = data.transactions || [];
        document.getElementById("tx-total-sum-box").textContent = formatPeso(data.summary?.filteredTotalAmount || 0);

        if (cachedTransactions.length === 0) {
          tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px;">No verified transactions match the selected filter.</td></tr>';
        } else {
          tbody.innerHTML = cachedTransactions.map(t => `
            <tr>
              <td><strong>${escapeHtml(t.referenceNumber)}</strong></td>
              <td><strong>${escapeHtml(t.tenant?.name || "Tenant")}</strong></td>
              <td>Unit ${escapeHtml(t.unit?.unitNumber || "N/A")}</td>
              <td><span class="status-pill" style="background:#e0f2fe;color:#0369a1;text-transform:capitalize;">${escapeHtml(t.type)}</span></td>
              <td><span class="status-pill" style="background:#f3f4f6;color:#374151;text-transform:uppercase;">${escapeHtml(t.method)}</span></td>
              <td><strong style="color:var(--teal);">${formatPeso(t.amount)}</strong></td>
              <td>${formatDate(t.date)}</td>
              <td>
                <button class="btn-action btn-outline" style="font-size:11px;padding:4px 8px;" onclick="viewOfficialReceipt('${t.id}')">
                  📄 Print Receipt
                </button>
              </td>
            </tr>
          `).join("");
        }

        // Render locked units overview
        renderLockedUnits(data.depositLockRecords?.records || []);
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--red);padding:20px;">Error loading transactions: ${escapeHtml(err.message)}</td></tr>`;
      }
    }

    function renderLockedUnits(lockedUnits) {
      const tbody = document.getElementById("locked-units-table-body");
      if (!lockedUnits.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No units are currently locked by reservation deposits.</td></tr>';
        return;
      }
      tbody.innerHTML = lockedUnits.map(u => `
        <tr>
          <td><strong>Unit ${escapeHtml(u.unitNumber)}</strong></td>
          <td>${escapeHtml(u.roomType || "Standard")}</td>
          <td><strong>${escapeHtml(u.reservedBy)}</strong></td>
          <td><strong>${formatPeso(u.depositAmount)}</strong></td>
          <td><span class="status-pill" style="background:#fee2e2;color:#991b1b;">🔒 Locked</span></td>
          <td><code>${escapeHtml(u.referenceNumber || "N/A")}</code></td>
        </tr>
      `).join("");
    }

    // L-012: Open printable official receipt in a popup or new tab
    function viewOfficialReceipt(paymentId) {
      const url = `${API_RECEIPTS}/${paymentId}/print`;
      const printWin = window.open(url, "_blank");
      if (!printWin) {
        window.location.href = url;
      }
    }

    // ── L-011: Record Manual Payment ───────────────────────────────────────────
    async function initManualPaymentTab() {
      const dateInput = document.getElementById("mp-date");
      if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split("T")[0];
      }

      const tenantSelect = document.getElementById("mp-tenant-select");
      try {
        const res = await fetch(API_TENANTS, { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        const tenants = data.tenants || [];
        tenantSelect.innerHTML = '<option value="">-- Choose Tenant --</option>' + tenants.map(t => `
          <option value="${t.id || t._id}">${escapeHtml(t.name || `${t.firstName || ""} ${t.lastName || ""}`.trim() || "Tenant")} (${escapeHtml(t.email)})</option>
        `).join("");
      } catch (err) {
        tenantSelect.innerHTML = '<option value="">Error loading tenants</option>';
      }
    }

    async function loadTenantUnpaidBills(tenantId) {
      const billSelect = document.getElementById("mp-bill-select");
      const hint = document.getElementById("mp-bill-hint");
      hint.textContent = "";
      document.getElementById("mp-amount").value = "";

      if (!tenantId) {
        billSelect.innerHTML = '<option value="">-- Select a tenant first --</option>';
        return;
      }

      billSelect.innerHTML = '<option value="">Loading unpaid bills…</option>';
      try {
        const res = await fetch(`${API_MANUAL_PAYMENTS}/unpaid-bills/${tenantId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        const bills = data.bills || [];

        if (bills.length === 0) {
          billSelect.innerHTML = '<option value="">🎉 No unpaid bills found for this tenant</option>';
          hint.textContent = "This tenant has no outstanding dues.";
          return;
        }

        billSelect.innerHTML = '<option value="">-- Choose Bill to Cover --</option>' + bills.map(b => {
          const monthStr = b.billingMonth ? new Date(b.billingMonth).toLocaleDateString("en-PH", { month: "long", year: "numeric" }) : "Current";
          return `<option value="${b._id}" data-remaining="${b.remainingBalance}" data-total="${b.totalDue}">
            ${monthStr} - Remaining: ₱${Number(b.remainingBalance).toFixed(2)} (Total: ₱${Number(b.totalDue).toFixed(2)})
          </option>`;
        }).join("");
      } catch (err) {
        billSelect.innerHTML = '<option value="">Error loading bills</option>';
      }
    }

    function handleBillSelection(selectEl) {
      const selectedOption = selectEl.options[selectEl.selectedIndex];
      const remaining = selectedOption.getAttribute("data-remaining");
      const hint = document.getElementById("mp-bill-hint");
      const amountInput = document.getElementById("mp-amount");

      if (remaining) {
        hint.textContent = `Remaining balance: ₱${Number(remaining).toFixed(2)}. Overpayment is strictly blocked.`;
        amountInput.value = Number(remaining).toFixed(2);
        amountInput.max = remaining;
      } else {
        hint.textContent = "";
        amountInput.value = "";
      }
    }

    function handleMethodChange(val) {
      const refInput = document.getElementById("mp-reference");
      const reqLabel = document.getElementById("mp-ref-required-label");
      if (val === "bank") {
        refInput.required = true;
        reqLabel.textContent = "(Required for Bank Transfers)";
        reqLabel.style.color = "var(--red)";
      } else {
        refInput.required = false;
        reqLabel.textContent = "(Optional for Cash - auto-generated if blank)";
        reqLabel.style.color = "var(--muted)";
      }
    }

    function resetManualPaymentForm() {
      document.getElementById("mp-tenant-select").value = "";
      document.getElementById("mp-bill-select").innerHTML = '<option value="">-- Select a tenant first --</option>';
      document.getElementById("mp-bill-hint").textContent = "";
      document.getElementById("mp-amount").value = "";
      document.getElementById("mp-reference").value = "";
      document.getElementById("mp-date").value = new Date().toISOString().split("T")[0];
    }

    async function handleManualPaymentSubmit(e) {
      e.preventDefault();
      const submitBtn = document.getElementById("mp-submit-btn");
      const tenantId = document.getElementById("mp-tenant-select").value;
      const billingId = document.getElementById("mp-bill-select").value;
      const amount = parseFloat(document.getElementById("mp-amount").value);
      const method = document.getElementById("mp-method").value;
      const referenceNumber = document.getElementById("mp-reference").value.trim();
      const dateReceived = document.getElementById("mp-date").value;

      if (!tenantId || !billingId) {
        showAlert("Please select a tenant and an unpaid bill.");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Recording...";

      try {
        const res = await fetch(API_MANUAL_PAYMENTS, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            tenantId,
            billingId,
            amount,
            method,
            referenceNumber,
            dateReceived
          })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to record manual payment.");

        showAlert(data.message, true);
        resetManualPaymentForm();

        setTimeout(() => {
          switchDashboardTab("transactions");
        }, 1200);
      } catch (err) {
        showAlert(err.message, false);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "💾 Record & Approve Payment";
      }
    }

    async function handleLogout() {
      const confirmed = window.confirm("Are you sure you want to log out?");
      if (!confirmed) return;

      const btn = document.getElementById("btn-logout");
      btn.disabled = true;
      btn.textContent = "Logging out...";

      try {
        await fetch(`${API_BASE}/api/landlady/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          }
        });
      } catch (err) {
        console.error("Logout error:", err);
      } finally {
        localStorage.removeItem("landladyToken");
        window.location.href = "login.html";
      }
    }

    // btn-logout is injected by loader.js into the sidebar — wait for DOM readiness
    function bindLogoutBtn() {
      const btn = document.getElementById('btn-logout');
      if (btn && !btn.dataset.bound) {
        btn.dataset.bound = 'true';
        btn.addEventListener('click', handleLogout);
      } else if (!btn) {
        setTimeout(bindLogoutBtn, 200); // retry if sidebar not yet injected
      }
    }
    bindLogoutBtn();
    // Handle URL hash navigation for tabs
    const initialTab = window.location.hash.replace("#", "");
    if (["calendar", "reminders", "records", "reservations", "transactions", "manual-payment"].includes(initialTab)) {
      switchDashboardTab(initialTab);
    }


    // Initial load
    if (token) {
      loadCalendar();
      // Pre-fetch badge counters
      fetch(`${API_REMINDERS}/unpaid`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json()).then(d => { if (d.tenants) document.getElementById("badge-unpaid").textContent = d.tenants.length; }).catch(() => { });
      fetch(`${API_RESERVATIONS}?status=pending`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json()).then(d => { if (d.counts && d.counts.pending) document.getElementById("badge-resv-pending").textContent = d.counts.pending; }).catch(() => { });
    }
