const API_BASE = window.APP_CONFIG.API_BASE + "/api/landlady";const API = API_BASE;
    const token = localStorage.getItem("landladyToken");
    const select = document.getElementById("bill-select");
    const settings = document.getElementById("settings");
    const alertBox = document.getElementById("alert");
    let bills = [];
    function show(message, success) { alertBox.hidden = false; alertBox.className = success ? "alert success" : "alert"; alertBox.textContent = message; }
    function dateOnly(value) { return value ? new Date(value).toISOString().slice(0, 10) : ""; }
    async function request(path, options) {
      const response = await fetch(API + path, { ...options, headers: { ...(options && options.headers || {}), Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 || response.status === 403) { localStorage.removeItem("landladyToken"); location.href = "login.html"; return null; }
      if (!response.ok) throw new Error(data.message || "Request failed.");
      return data;
    }
    function renderOptions() {
      select.replaceChildren();
      bills.forEach((bill) => { const option = document.createElement("option"); option.value = bill.id; option.textContent = `${bill.tenant ? `${bill.tenant.firstName || ""} ${bill.tenant.lastName || ""}`.trim() : "Tenant"} — ${dateOnly(bill.billingMonth)}`; select.append(option); });
    }
    async function loadSettings() {
      const data = await request(`/billing/${select.value}/settings`);
      if (!data) return;
      document.getElementById("grace").value = data.bill.gracePeriodDays;
      document.getElementById("penalty").value = data.bill.penaltyPerDay;
      document.getElementById("cutoff").value = dateOnly(data.bill.cutOffDate);
      const isSent = data.bill.reviewStatus === "sent";
      document.getElementById("grace").disabled = isSent;
      document.getElementById("penalty").disabled = isSent;
      document.getElementById("cutoff").disabled = isSent;
      document.getElementById("save").disabled = isSent;
      if (isSent) {
        show("This bill was already sent. Its billing settings are locked.", false);
      } else {
        alertBox.hidden = true;
      }
      settings.hidden = false;
    }
    async function loadBills() {
      if (!token) { location.href = "login.html"; return; }
      try { const data = await request("/billing"); bills = data?.bills || []; renderOptions(); if (bills.length) await loadSettings(); else show("No billing records available.", false); }
      catch (error) { show(error.message, false); }
    }
    select.addEventListener("change", () => loadSettings().catch((error) => show(error.message, false)));
    document.getElementById("save").addEventListener("click", async () => {
      const button = document.getElementById("save");
      button.disabled = true;
      try {
        const cutoff = document.getElementById("cutoff").value;
        await request(`/billing/${select.value}/settings`, { method:"PATCH", headers:{"Content-Type":"application/json"}, body: JSON.stringify({ gracePeriodDays:Number(document.getElementById("grace").value), penaltyPerDay:Number(document.getElementById("penalty").value), cutOffDate:cutoff || null }) });
        show("Billing settings saved. Opening Bill Review...", true);
        setTimeout(() => { location.href = `bill-review.html?billingId=${encodeURIComponent(select.value)}`; }, 250);
      } catch (error) { show(error.message, false); } finally { button.disabled = false; }
    });
    document.getElementById("logout").addEventListener("click", () => { localStorage.removeItem("landladyToken"); location.href = "login.html"; });
    loadBills();
