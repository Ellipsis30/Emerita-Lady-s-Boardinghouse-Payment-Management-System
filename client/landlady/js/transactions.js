const API_BASE = window.APP_CONFIG.API_BASE;
  const token = localStorage.getItem("landladyToken");
  if (!token) {
    location.replace("login.html");
  }

  let currentPage = 1;
  const LIMIT = 10;

  // ── Logout ──────────────────────────────────────────────────────────────────
  // Logout (btn-logout injected by loader.js sidebar)
  (function bindLogout() {
    const btn = document.getElementById('btn-logout');
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = 'true';
      btn.addEventListener('click', () => {
        localStorage.removeItem('landladyToken');
        location.replace('login.html');
      });
    } else if (!btn) {
      setTimeout(bindLogout, 200);
    }
  })();

  function formatPeso(num) {
    return "₱" + Number(num || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDate(val) {
    if (!val) return "—";
    return new Date(val).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
  }

  function escHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ── Load Tenant dropdown for filter ─────────────────────────────────────────
  async function loadTenantsList() {
    try {
      const res = await fetch(`${API_BASE}/api/landlady/tenants`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return;
      const data = await res.json();
      const select = document.getElementById("fTenant");
      (data.tenants || []).forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = `${t.name} (${t.email})`;
        select.appendChild(opt);
      });
    } catch (_) {}
  }

  // ── Load Transactions (L-010) ───────────────────────────────────────────────
  async function loadTransactions(page = 1) {
    const txBody = document.getElementById("txBody");
    const lockedBody = document.getElementById("lockedBody");
    const pageBar = document.getElementById("paginationBar");

    txBody.innerHTML = `<tr><td colspan="8"><div class="state-box"><div class="icon">🔄</div><div class="ttl">Loading verified transactions…</div></div></td></tr>`;

    const type   = document.getElementById("fType").value;
    const method = document.getElementById("fMethod").value;
    const month  = document.getElementById("fMonth").value;
    const tenantId = document.getElementById("fTenant").value;

    const params = new URLSearchParams({ page, limit: LIMIT });
    if (type && type !== "all") params.set("type", type);
    if (method && method !== "all") params.set("method", method);
    if (month && month !== "all") params.set("month", month);
    if (tenantId) params.set("tenantId", tenantId);

    try {
      const res = await fetch(`${API_BASE}/api/landlady/transactions?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401) {
        localStorage.removeItem("landladyToken");
        location.replace("login.html");
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to load transactions.");
      }

      const data = await res.json();

      // Metric Summary Boxes
      document.getElementById("sumTotal").textContent = formatPeso(data.summary?.filteredTotalAmount || 0);
      document.getElementById("sumCount").textContent = `${data.summary?.filteredCount || 0} verified transaction(s)`;
      document.getElementById("txCount").textContent  = (data.summary?.filteredCount || 0).toLocaleString();
      document.getElementById("txPaginationStatus").textContent = `Page ${page} of ${data.pagination?.totalPages || 1}`;

      const lockedRecords = data.depositLockRecords?.records || [];
      document.getElementById("lockedCount").textContent = data.depositLockRecords?.lockedUnitsCount ?? lockedRecords.length;

      // Render Transactions Table
      const txList = data.transactions || [];
      if (txList.length === 0) {
        txBody.innerHTML = `<tr><td colspan="8"><div class="state-box"><div class="icon">📭</div><div class="ttl">No transactions found</div><div class="msg">Try adjusting your filters or record a new payment.</div></div></td></tr>`;
      } else {
        txBody.innerHTML = txList.map(t => {
          const typeClass = (t.type || "other").toLowerCase();
          const methodClass = (t.method || "cash").toLowerCase();
          const printUrl = `${API_BASE}/api/landlady/receipts/${t.id}/print?token=${encodeURIComponent(token)}`;
          const downloadUrl = `${API_BASE}/api/landlady/receipts/${t.id}/download?token=${encodeURIComponent(token)}`;

          return `<tr>
            <td class="cell-mono">${escHtml(t.referenceNumber)}</td>
            <td><strong>${escHtml(t.tenant?.name || "Tenant")}</strong><br><span style="font-size:11px;color:var(--muted);">${escHtml(t.tenant?.email || "")}</span></td>
            <td>Unit ${escHtml(t.unit?.unitNumber || "N/A")}</td>
            <td><span class="status-pill ${typeClass}">${escHtml(t.type)}</span></td>
            <td><span class="status-pill ${methodClass}">${escHtml(t.method)}</span></td>
            <td><strong style="color:var(--teal);">${formatPeso(t.amount)}</strong></td>
            <td>${formatDate(t.date)}</td>
            <td>
              <div style="display:flex;gap:6px;">
                <a class="btn-receipt" href="${printUrl}" target="_blank">📄 Print</a>
                <a class="btn-receipt" href="${downloadUrl}">⬇ PDF</a>
              </div>
            </td>
          </tr>`;
        }).join("");
      }

      // Render Locked Units Table (L-010)
      if (lockedRecords.length === 0) {
        lockedBody.innerHTML = `<tr><td colspan="7"><div class="state-box"><div class="icon">🔓</div><div class="ttl">No locked units</div><div class="msg">No room units are currently held by pending or approved reservations.</div></div></td></tr>`;
      } else {
        lockedBody.innerHTML = lockedRecords.map(u => `
          <tr>
            <td><strong>Unit ${escHtml(u.unitNumber)}</strong></td>
            <td>${escHtml(u.roomType || "Standard")}</td>
            <td><strong>${escHtml(u.reservedBy)}</strong></td>
            <td><strong style="color:var(--teal);">${formatPeso(u.depositAmount)}</strong></td>
            <td><span class="status-pill locked">🔒 Locked</span></td>
            <td class="cell-mono">${escHtml(u.referenceNumber || "—")}</td>
            <td>${formatDate(u.reservationDate)}</td>
          </tr>
        `).join("");
      }

      // Render Pagination
      renderPagination(page, data.pagination?.totalPages || 1, data.pagination?.totalRecords || 0);

    } catch (err) {
      txBody.innerHTML = `<tr><td colspan="8"><div class="state-box"><div class="icon">⚠️</div><div class="ttl">Error loading transactions</div><div class="msg">${escHtml(err.message)}</div></div></td></tr>`;
      lockedBody.innerHTML = `<tr><td colspan="7"><div class="state-box"><div class="icon">⚠️</div><div class="ttl">Error</div><div class="msg">${escHtml(err.message)}</div></div></td></tr>`;
    }
  }

  // ── Pagination Builder ──────────────────────────────────────────────────────
  function renderPagination(page, totalPages, total) {
    const bar  = document.getElementById("paginationBar");
    const info = document.getElementById("pageInfo");
    const btns = document.getElementById("pageBtns");

    if (totalPages <= 1) {
      bar.style.display = "none";
      return;
    }

    const from = (page - 1) * LIMIT + 1;
    const to   = Math.min(page * LIMIT, total);
    info.textContent = `Showing ${from}–${to} of ${total} records`;

    const pages = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push("…");
      for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i);
      if (page < totalPages - 2) pages.push("…");
      pages.push(totalPages);
    }

    btns.innerHTML = `
      <button class="page-btn" ${page === 1 ? "disabled" : ""} data-p="${page - 1}">‹ Prev</button>
      ${pages.map(p => p === "…"
        ? `<span class="page-btn" style="cursor:default;border:none;">…</span>`
        : `<button class="page-btn ${p === page ? "active" : ""}" data-p="${p}">${p}</button>`
      ).join("")}
      <button class="page-btn" ${page === totalPages ? "disabled" : ""} data-p="${page + 1}">Next ›</button>
    `;

    btns.querySelectorAll("[data-p]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentPage = parseInt(btn.dataset.p, 10);
        loadTransactions(currentPage);
      });
    });

    bar.style.display = "flex";
  }

  // ── Event Handlers ──────────────────────────────────────────────────────────
  document.getElementById("btnFilter").addEventListener("click", () => {
    currentPage = 1;
    loadTransactions(1);
  });

  document.getElementById("btnReset").addEventListener("click", () => {
    document.getElementById("fType").value = "all";
    document.getElementById("fMethod").value = "all";
    document.getElementById("fMonth").value = "all";
    document.getElementById("fTenant").value = "";
    currentPage = 1;
    loadTransactions(1);
  });

  document.getElementById("fType").addEventListener("change", () => { currentPage = 1; loadTransactions(1); });
  document.getElementById("fMethod").addEventListener("change", () => { currentPage = 1; loadTransactions(1); });
  document.getElementById("fMonth").addEventListener("change", () => { currentPage = 1; loadTransactions(1); });
  document.getElementById("fTenant").addEventListener("change", () => { currentPage = 1; loadTransactions(1); });

  // ── Init ─────────────────────────────────────────────────────────────────────
  loadTenantsList();
  loadTransactions(1);
