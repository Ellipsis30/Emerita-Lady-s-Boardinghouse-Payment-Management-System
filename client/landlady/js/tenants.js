const API_BASE = window.APP_CONFIG.API_BASE;const API_URL = `${API_BASE}/api/landlady/tenants`;
    const token = localStorage.getItem("landladyToken");
    const loading = document.getElementById("loading");
    const tableWrap = document.getElementById("table-wrap");
    const emptyState = document.getElementById("empty-state");
    const alertBox = document.getElementById("alert-box");
    let searchTimer;
    let latestRequestId = 0;

    function formatDate(value) {
      if (!value) return "—";
      return new Date(value).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    }

    function setCellText(cell, value, className) {
      const span = document.createElement("span");
      if (className) span.className = className;
      span.textContent = value;
      cell.append(span);
    }

    function renderTenants(tenants) {
      const rows = document.getElementById("tenant-rows");
      rows.replaceChildren();
      document.getElementById("result-count").textContent =
        `${tenants.length} tenant${tenants.length === 1 ? "" : "s"}`;
      tableWrap.hidden = tenants.length === 0;
      emptyState.hidden = tenants.length !== 0;

      for (const tenant of tenants) {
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

        row.append(nameCell, unitCell, statusCell, dueDateCell, amountCell);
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
        alertBox.hidden = false;
      } finally {
        if (requestId === latestRequestId) loading.hidden = true;
      }
    }

    document.getElementById("search").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadTenants, 250);
    });
    document.getElementById("status-filter").addEventListener("change", loadTenants);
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
})()

    loadTenants();
