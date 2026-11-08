(() => {
      const API_BASE = window.APP_CONFIG.API_BASE;
      const API = `${API_BASE}/api/landlady/audit-log`;
      let currentPage = 1;
      const PAGE_LIMIT = 25;
      let totalPages = 1;

      const token = localStorage.getItem("landladyToken");
      if (!token) { window.location.href = "login.html"; }

      // Elements
      const alertBox = document.getElementById("alert-box");
      const loading = document.getElementById("state-loading");
      const empty = document.getElementById("state-empty");
      const summaryBar = document.getElementById("summary-bar");
      const tableWrap = document.getElementById("table-wrap");
      const logRows = document.getElementById("log-rows");
      const resultCount = document.getElementById("result-count");
      const pagination = document.getElementById("pagination");
      const pageInfo = document.getElementById("page-info");
      const prevBtn = document.getElementById("btn-prev");
      const nextBtn = document.getElementById("btn-next");
      const actionSel = document.getElementById("input-action");

      // Load distinct actions for dropdown
      async function loadActions() {
        try {
          const res = await fetch(`${API}/actions`, { headers: { Authorization: `Bearer ${token}` } });
          if (!res.ok) return;
          const data = await res.json();
          for (const action of (data.actions || [])) {
            const opt = document.createElement("option");
            opt.value = action;
            opt.textContent = action;
            actionSel.appendChild(opt);
          }
        } catch (_) { }
      }

      function getFilters() {
        return {
          search: document.getElementById("input-search").value.trim(),
          action: document.getElementById("input-action").value,
          from: document.getElementById("input-from").value,
          to: document.getElementById("input-to").value,
        };
      }

      function formatDate(iso) {
        if (!iso) return "—";
        const d = new Date(iso);
        return d.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
      }

      function actionChipClass(action) {
        if (!action) return "";
        if (action.includes("login")) return "login";
        if (action.includes("payment") && action.includes("approved")) return "approved";
        if (action.includes("payment") && action.includes("rejected")) return "rejected";
        if (action.includes("payment")) return "payment";
        return "";
      }

      function showError(msg) {
        alertBox.textContent = msg;
        alertBox.hidden = false;
      }

      function clearError() { alertBox.hidden = true; alertBox.textContent = ""; }

      async function loadLogs(page = 1) {
        clearError();
        loading.hidden = false;
        tableWrap.hidden = true;
        empty.hidden = true;
        summaryBar.hidden = true;
        pagination.hidden = true;

        const { search, action, from, to } = getFilters();
        const params = new URLSearchParams({ page, limit: PAGE_LIMIT });
        if (search) params.set("search", search);
        if (action) params.set("action", action);
        if (from) params.set("from", from);
        if (to) params.set("to", to);

        try {
          const res = await fetch(`${API}?${params}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await res.json();

          if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("landladyToken");
            window.location.href = "login.html";
            return;
          }
          if (!res.ok) {
            showError(data.message || "Could not load the audit log.");
            return;
          }

          const logs = data.logs || [];
          const total = data.total || data.pagination?.total || 0;
          totalPages = data.totalPages || data.pagination?.pages || 1;
          currentPage = page;

          if (logs.length === 0) {
            empty.hidden = false;
          } else {
            renderLogs(logs);
            tableWrap.hidden = false;
            summaryBar.hidden = false;
            resultCount.textContent = `${total.toLocaleString()} log entr${total === 1 ? "y" : "ies"}`;

            if (totalPages > 1) {
              pagination.hidden = false;
              pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
              prevBtn.disabled = currentPage <= 1;
              nextBtn.disabled = currentPage >= totalPages;
            }
          }
        } catch (err) {
          showError(err instanceof TypeError
            ? "Cannot connect to the server. Is it running?"
            : err.message || "Unexpected error.");
        } finally {
          loading.hidden = true;
        }
      }

      function renderLogs(logs) {
        logRows.replaceChildren();
        for (const log of logs) {
          const tr = document.createElement("tr");

          // Timestamp
          const tdTime = document.createElement("td");
          tdTime.className = "timestamp";
          tdTime.textContent = formatDate(log.createdAt);

          // Actor
          const tdActor = document.createElement("td");
          const actorName = document.createElement("span");
          actorName.textContent = log.actor?.name || "Unknown";
          const actorType = document.createElement("span");
          actorType.className = `actor-type ${log.actor?.type || ""}`;
          actorType.textContent = log.actor?.type || "";
          tdActor.appendChild(actorName);
          tdActor.appendChild(actorType);

          // Action chip
          const tdAction = document.createElement("td");
          const chip = document.createElement("span");
          chip.className = `action-chip ${actionChipClass(log.action)}`;
          chip.textContent = log.action || "—";
          tdAction.appendChild(chip);

          // Description
          const tdDesc = document.createElement("td");
          tdDesc.className = "description";
          tdDesc.textContent = log.description || "—";

          // Target
          const tdTarget = document.createElement("td");
          tdTarget.className = "target";
          tdTarget.textContent = log.target || "—";

          // IP
          const tdIp = document.createElement("td");
          tdIp.className = "ip";
          tdIp.textContent = log.ipAddress || "—";

          tr.append(tdTime, tdActor, tdAction, tdDesc, tdTarget, tdIp);
          logRows.appendChild(tr);
        }
      }

      // Event listeners
      document.getElementById("btn-apply").addEventListener("click", () => loadLogs(1));
      document.getElementById("btn-reset").addEventListener("click", () => {
        document.getElementById("input-search").value = "";
        document.getElementById("input-action").value = "";
        document.getElementById("input-from").value = "";
        document.getElementById("input-to").value = "";
        loadLogs(1);
      });
      document.getElementById("input-search").addEventListener("keydown", (e) => {
        if (e.key === "Enter") loadLogs(1);
      });
      prevBtn.addEventListener("click", () => { if (currentPage > 1) loadLogs(currentPage - 1); });
      nextBtn.addEventListener("click", () => { if (currentPage < totalPages) loadLogs(currentPage + 1); });

      (function bindLogout() {
  const _lb = document.getElementById('btn-logout');
  if (_lb && !_lb.dataset.bound) {
    _lb.dataset.bound = 'true';
    _lb.addEventListener('click', () => {
        localStorage.removeItem("landladyToken");
        window.location.href = "login.html";
      });
  } else if (!_lb) {
    setTimeout(bindLogout, 200);
  }
})()

      // Initialize
      loadActions();
      loadLogs(1);
    })();
