(() => {
      const API_BASE = window.APP_CONFIG.API_BASE;
      const API = `${API_BASE}/api/landlady/audit-log`;
      let currentPage = 1;
      const PAGE_LIMIT = 25;
      let totalPages = 1;

      let attemptPage = 1;
      let attemptTotalPages = 1;
      let attemptsLoaded = false;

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
      const actorSel = document.getElementById("input-actor");

      const panelActivity = document.getElementById("panel-activity");
      const panelAccess = document.getElementById("panel-access");
      const tabActivity = document.getElementById("tab-btn-activity");
      const tabAccess = document.getElementById("tab-btn-access");

      const attemptAlert = document.getElementById("attempt-alert");
      const attemptLoading = document.getElementById("attempt-loading");
      const attemptEmpty = document.getElementById("attempt-empty");
      const attemptSummary = document.getElementById("attempt-summary");
      const attemptTableWrap = document.getElementById("attempt-table-wrap");
      const attemptRows = document.getElementById("attempt-rows");
      const attemptCount = document.getElementById("attempt-count");
      const attemptPagination = document.getElementById("attempt-pagination");
      const attemptPageInfo = document.getElementById("attempt-page-info");
      const attemptPrev = document.getElementById("btn-attempt-prev");
      const attemptNext = document.getElementById("btn-attempt-next");
      const resultSel = document.getElementById("input-result");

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

      // Load admin accounts for the "who" filter
      async function loadActors() {
        try {
          const res = await fetch(`${API}/actors`, { headers: { Authorization: `Bearer ${token}` } });
          if (!res.ok) return;
          const data = await res.json();
          for (const actor of (data.actors || [])) {
            const opt = document.createElement("option");
            opt.value = actor.id;
            opt.textContent = actor.name;
            actorSel.appendChild(opt);
          }
        } catch (_) { }
      }

      function getFilters() {
        return {
          search: document.getElementById("input-search").value.trim(),
          actor: actorSel.value,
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

      function relativeTime(iso) {
        if (!iso) return "";
        const diffMs = Date.now() - new Date(iso).getTime();
        const mins = Math.round(diffMs / 60000);
        if (mins < 1) return "just now";
        if (mins < 60) return `${mins} min ago`;
        const hours = Math.round(mins / 60);
        if (hours < 24) return `${hours} hr ago`;
        const days = Math.round(hours / 24);
        if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
        return "";
      }

      function timestampCell(iso) {
        const td = document.createElement("td");
        td.className = "timestamp";
        td.textContent = formatDate(iso);
        const rel = relativeTime(iso);
        if (rel) {
          const span = document.createElement("span");
          span.className = "ts-rel";
          span.textContent = rel;
          td.appendChild(span);
        }
        td.title = iso ? new Date(iso).toISOString() : "";
        return td;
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

        const { search, actor, action, from, to } = getFilters();
        const params = new URLSearchParams({ page, limit: PAGE_LIMIT });
        if (search) params.set("search", search);
        if (actor) params.set("actor", actor);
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
          const tdTime = timestampCell(log.createdAt);

          // Actor
          const tdActor = document.createElement("td");
          const actorName = document.createElement("span");
          actorName.textContent = log.actor?.name || "Unknown";
          const actorType = document.createElement("span");
          actorType.className = `actor-type ${log.actor?.type || ""}`;
          actorType.textContent = log.actor?.type === "landlady" ? "admin" : (log.actor?.type || "");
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

      // ── Access attempts ──────────────────────────────────────────────────
      function showAttemptError(msg) {
        attemptAlert.textContent = msg;
        attemptAlert.hidden = false;
      }

      async function loadAttempts(page = 1) {
        attemptAlert.hidden = true;
        attemptLoading.hidden = false;
        attemptTableWrap.hidden = true;
        attemptEmpty.hidden = true;
        attemptSummary.hidden = true;
        attemptPagination.hidden = true;

        const params = new URLSearchParams({ page, limit: PAGE_LIMIT });
        if (resultSel.value) params.set("result", resultSel.value);

        try {
          const res = await fetch(`${API}/access-attempts?${params}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await res.json();

          if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("landladyToken");
            window.location.href = "login.html";
            return;
          }
          if (!res.ok) {
            showAttemptError(data.message || "Could not load access attempts.");
            return;
          }

          const attempts = data.attempts || [];
          const total = data.total || 0;
          attemptTotalPages = data.totalPages || 1;
          attemptPage = page;

          if (attempts.length === 0) {
            attemptEmpty.hidden = false;
          } else {
            renderAttempts(attempts);
            attemptTableWrap.hidden = false;
            attemptSummary.hidden = false;
            attemptCount.textContent = `${total.toLocaleString()} access attempt${total === 1 ? "" : "s"}`;

            if (attemptTotalPages > 1) {
              attemptPagination.hidden = false;
              attemptPageInfo.textContent = `Page ${attemptPage} of ${attemptTotalPages}`;
              attemptPrev.disabled = attemptPage <= 1;
              attemptNext.disabled = attemptPage >= attemptTotalPages;
            }
          }
        } catch (err) {
          showAttemptError(err instanceof TypeError
            ? "Cannot connect to the server. Is it running?"
            : err.message || "Unexpected error.");
        } finally {
          attemptLoading.hidden = true;
        }
      }

      function renderAttempts(attempts) {
        attemptRows.replaceChildren();
        for (const a of attempts) {
          const tr = document.createElement("tr");

          const tdTime = timestampCell(a.attemptedAt);

          const tdWho = document.createElement("td");
          const whoName = document.createElement("span");
          whoName.textContent = a.actor?.name || "Unknown";
          const whoType = document.createElement("span");
          whoType.className = `actor-type ${a.actorType}`;
          whoType.textContent = a.actorType === "landlady" ? "admin" : "tenant";
          tdWho.appendChild(whoName);
          tdWho.appendChild(whoType);

          const tdIdentifier = document.createElement("td");
          tdIdentifier.className = "target";
          tdIdentifier.textContent = a.identifierUsed || "—";

          const tdResult = document.createElement("td");
          const badge = document.createElement("span");
          badge.className = `result-badge ${a.isSuccessful ? "success" : "failed"}`;
          badge.textContent = a.isSuccessful ? "Successful" : "Failed";
          tdResult.appendChild(badge);

          const tdReason = document.createElement("td");
          tdReason.className = "description";
          tdReason.textContent = a.failureReason || "—";

          const tdIp = document.createElement("td");
          tdIp.className = "ip";
          tdIp.textContent = a.ipAddress || "—";

          tr.append(tdTime, tdWho, tdIdentifier, tdResult, tdReason, tdIp);
          attemptRows.appendChild(tr);
        }
      }

      // ── Tabs ─────────────────────────────────────────────────────────────
      function switchTab(tab) {
        const isActivity = tab === "activity";
        panelActivity.hidden = !isActivity;
        panelAccess.hidden = isActivity;
        tabActivity.classList.toggle("is-active", isActivity);
        tabAccess.classList.toggle("is-active", !isActivity);
        tabActivity.setAttribute("aria-selected", String(isActivity));
        tabAccess.setAttribute("aria-selected", String(!isActivity));

        if (!isActivity && !attemptsLoaded) {
          attemptsLoaded = true;
          loadAttempts(1);
        }
      }

      // Event listeners
      tabActivity.addEventListener("click", () => switchTab("activity"));
      tabAccess.addEventListener("click", () => switchTab("access"));

      document.getElementById("btn-apply").addEventListener("click", () => loadLogs(1));
      document.getElementById("btn-reset").addEventListener("click", () => {
        document.getElementById("input-search").value = "";
        actorSel.value = "";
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

      document.getElementById("btn-apply-attempts").addEventListener("click", () => loadAttempts(1));
      attemptPrev.addEventListener("click", () => { if (attemptPage > 1) loadAttempts(attemptPage - 1); });
      attemptNext.addEventListener("click", () => { if (attemptPage < attemptTotalPages) loadAttempts(attemptPage + 1); });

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
      loadActors();
      loadLogs(1);
    })();
