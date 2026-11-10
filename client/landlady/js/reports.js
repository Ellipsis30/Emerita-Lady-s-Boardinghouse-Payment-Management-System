const API_BASE = window.APP_CONFIG.API_BASE;
      const API = `${API_BASE}/api/landlady/reports`;
    const token = localStorage.getItem("landladyToken");
    const fromInput = document.getElementById("from-date");
    const toInput = document.getElementById("to-date");
    const today = new Date();
    const dateString = (date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
    fromInput.value = dateString(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)));
    toInput.value = dateString(today);

    function showAlert(message) {
      const box = document.getElementById("alert-box");
      box.textContent = message;
      box.hidden = false;
    }

    function params() {
      return new URLSearchParams({ from: fromInput.value, to: toInput.value });
    }

    function money(value) {
      return Number(value || 0).toLocaleString("en-PH", { style: "currency", currency: "PHP" });
    }

    function addRow(tbody, label, value, formatMoney = false) {
      const row = document.createElement("tr");
      const nameCell = document.createElement("th");
      const valueCell = document.createElement("td");
      nameCell.scope = "row";
      nameCell.textContent = label;
      valueCell.textContent = formatMoney ? money(value) : String(value);
      row.append(nameCell, valueCell);
      tbody.append(row);
    }

    async function loadReport() {
      if (!token) {
        window.location.href = "login.html";
        return;
      }
      const button = document.getElementById("run-report");
      button.disabled = true;
      document.getElementById("alert-box").hidden = true;
      try {
        const response = await fetch(`${API}?${params()}`, { headers: { Authorization: `Bearer ${token}` } });
        const data = await response.json();
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }
        if (!response.ok) throw new Error(data.message || "Could not generate the report.");
        document.getElementById("period-label").textContent = `${data.period.from} to ${data.period.to}`;
        document.getElementById("total-collected").textContent = money(data.financial.totalCollected);
        document.getElementById("unpaid").textContent = money(data.financial.unpaid);
        document.getElementById("overdue").textContent = money(data.financial.overdue);
        document.getElementById("penalties").textContent = data.financial.penaltyTrackingAvailable
          ? money(data.financial.penaltiesCollected)
          : "Not tracked";
        document.getElementById("penalty-note").hidden = data.financial.penaltyTrackingAvailable;

        const methodRows = document.getElementById("method-rows");
        methodRows.replaceChildren();
        for (const [method, total] of Object.entries(data.financial.breakdownByMethod)) {
          addRow(methodRows, method.toUpperCase(), total, true);
        }
        const operationRows = document.getElementById("operation-rows");
        operationRows.replaceChildren();
        addRow(operationRows, "Occupied units", data.operations.occupiedUnits);
        addRow(operationRows, "Vacant units", data.operations.vacantUnits);
        addRow(operationRows, "Active tenants", data.operations.activeTenants);
        addRow(operationRows, "Locked reservations", data.operations.lockedReservations);
      } catch (error) {
        showAlert(error.message || "Unable to connect to the server.");
      } finally {
        button.disabled = false;
      }
    }

    document.getElementById("period-form").addEventListener("submit", (event) => {
      event.preventDefault();
      loadReport();
    });
    document.getElementById("export-csv").addEventListener("click", async () => {
      try {
        const response = await fetch(`${API}/export.csv?${params()}`, { headers: { Authorization: `Bearer ${token}` } });
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.message || "Could not export the report.");
        }
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = "landlady-report.csv";
        link.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        showAlert(error.message || "Unable to export the report.");
      }
    });
    document.getElementById("export-pdf").addEventListener("click", () => {
      document.getElementById("print-generated").textContent =
        `Generated ${new Date().toLocaleString("en-PH")}`;
      window.print();
    });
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
    loadReport();
