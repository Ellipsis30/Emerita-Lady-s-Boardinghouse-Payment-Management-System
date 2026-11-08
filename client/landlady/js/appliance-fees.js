const API_BASE = window.APP_CONFIG.API_BASE;const API_URL = `${API_BASE}/api/landlady/billing`;
    const token = localStorage.getItem("landladyToken");

    const loading = document.getElementById("loading");
    const emptyState = document.getElementById("empty-state");
    const content = document.getElementById("content");
    const alertBox = document.getElementById("alert-box");
    const billSelect = document.getElementById("bill-select");
    const feeRows = document.getElementById("fee-rows");
    const chargeLines = document.getElementById("charge-lines");
    const saveButton = document.getElementById("btn-save");
    const addFeeButton = document.getElementById("btn-add-fee");

    let bills = [];
    let selectedBill = null;

    function formatPeso(value) {
      return `₱${Number(value || 0).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }

    function formatDate(value) {
      if (!value) return "—";

      return new Date(value).toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    }

    function showAlert(message, success = false) {
      alertBox.hidden = false;
      alertBox.className = success ? "alert success" : "alert";
      alertBox.textContent = message;
    }

    function clearAlert() {
      alertBox.hidden = true;
      alertBox.textContent = "";
    }

    function getTenantName(bill) {
      const tenant = bill.tenant || {};
      return [tenant.firstName, tenant.lastName].filter(Boolean).join(" ") || "Tenant";
    }

    function renderBillOptions() {
      billSelect.replaceChildren();

      bills.forEach((bill) => {
        const option = document.createElement("option");
        option.value = bill.id;
        option.textContent =
          `${getTenantName(bill)} — ${formatDate(bill.billingMonth)}`;
        billSelect.append(option);
      });

      billSelect.value = selectedBill.id;
    }

    function renderBillSummary() {
      document.getElementById("tenant-name").textContent = getTenantName(selectedBill);
      document.getElementById("billing-month").textContent =
        formatDate(selectedBill.billingMonth);
      document.getElementById("due-date").textContent =
        formatDate(selectedBill.dueDate);
      document.getElementById("subtotal").textContent =
        formatPeso(selectedBill.totals.subtotal);

      const status = document.getElementById("review-status");
      status.textContent = selectedBill.reviewStatus || "draft";

      const isSent = selectedBill.reviewStatus === "sent";
      status.style.background = isSent ? "#fff1f1" : "#fff5e8";
      status.style.color = isSent ? "var(--red)" : "var(--amber)";

      saveButton.disabled = isSent;
      addFeeButton.disabled = isSent;
    }

    function renderChargeLines() {
      chargeLines.replaceChildren();

      const rentRow = document.createElement("div");
      rentRow.className = "line-row";

      const rentName = document.createElement("span");
      rentName.className = "line-name";

      const rentLabel = document.createElement("span");
      rentLabel.className = "line-name-main";
      rentLabel.textContent = "Rent";

      const rentDetail = document.createElement("span");
      rentDetail.className = "line-name-detail";
      rentDetail.textContent = "Water, electricity, and Wi-Fi included";

      rentName.append(rentLabel, rentDetail);

      const rentAmount = document.createElement("span");
      rentAmount.className = "line-amount";
      rentAmount.textContent = formatPeso(selectedBill.rentAmount);

      rentRow.append(rentName, rentAmount);
      chargeLines.append(rentRow);

      for (const charge of selectedBill.utilityCharges || []) {
        const utilityRow = document.createElement("div");
        utilityRow.className = "line-row";

        const utilityName = document.createElement("span");
        utilityName.className = "line-name";
        utilityName.textContent = charge.label;

        const utilityAmount = document.createElement("span");
        utilityAmount.className = "line-amount";
        utilityAmount.textContent = formatPeso(charge.amount);

        utilityRow.append(utilityName, utilityAmount);
        chargeLines.append(utilityRow);
      }
    }

    function renderFeeRows() {
      feeRows.replaceChildren();

      const isSent = selectedBill.reviewStatus === "sent";

      (selectedBill.applianceFees || []).forEach((fee, index) => {
        const row = document.createElement("div");
        row.className = "fee-row";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.value = fee.name;
        nameInput.maxLength = 100;
        nameInput.required = true;
        nameInput.disabled = isSent;
        nameInput.setAttribute("aria-label", `Appliance ${index + 1} name`);

        const amountInput = document.createElement("input");
        amountInput.type = "number";
        amountInput.value = "100";
        amountInput.readOnly = true;
        amountInput.setAttribute("aria-label", `Appliance ${index + 1} amount`);

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "btn btn-danger";
        removeButton.textContent = "Remove";
        removeButton.disabled = isSent;

        removeButton.addEventListener("click", () => {
          selectedBill.applianceFees.splice(index, 1);
          renderFeeRows();
          updateSubtotal();
        });

        row.append(nameInput, amountInput, removeButton);
        feeRows.append(row);
      });

      updateSubtotal();
    }

    function readFeeRows() {
      return [...feeRows.querySelectorAll("input[type='text']")].map((input) => ({
        name: input.value.trim(),
        amount: 100,
      }));
    }

    function updateSubtotal() {
      const applianceTotal = readFeeRows().reduce(
        (sum, fee) => sum + fee.amount,
        0
      );

      const baseTotal =
        Number(selectedBill.rentAmount || 0) +
        (selectedBill.utilityCharges || []).reduce(
          (sum, charge) => sum + Number(charge.amount || 0),
          0
        );

      document.getElementById("updated-subtotal").textContent =
        formatPeso(baseTotal + applianceTotal);
    }

    function selectBill(billId) {
      selectedBill = bills.find((bill) => bill.id === billId);

      if (!selectedBill) return;

      renderBillSummary();
      renderChargeLines();
      renderFeeRows();
      clearAlert();
    }

    async function loadBills() {
      if (!token) {
        window.location.href = "login.html";
        return;
      }

      try {
        const response = await fetch(API_URL, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }

        if (!response.ok) {
          throw new Error(data.message || "Could not load billing records.");
        }

        bills = data.bills || [];

        loading.hidden = true;

        if (bills.length === 0) {
          emptyState.hidden = false;
          return;
        }

        selectedBill = bills[0];
        renderBillOptions();
        selectBill(selectedBill.id);
        content.hidden = false;
      } catch (error) {
        loading.hidden = true;
        showAlert(
          error instanceof TypeError
            ? "Unable to connect to the server. Check that it is running."
            : error.message
        );
      }
    }

    billSelect.addEventListener("change", () => {
      selectBill(billSelect.value);
    });

    addFeeButton.addEventListener("click", () => {
      if (selectedBill.reviewStatus === "sent") return;

      selectedBill.applianceFees.push({
        name: "",
        amount: 100,
      });

      renderFeeRows();
    });

    feeRows.addEventListener("input", updateSubtotal);

    saveButton.addEventListener("click", async () => {
      clearAlert();

      const applianceFees = readFeeRows();

      if (applianceFees.some((fee) => !fee.name)) {
        showAlert("Each appliance must have a name.");
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = "Saving…";

      try {
        const response = await fetch(
          `${API_URL}/${selectedBill.id}/appliance-fees`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ applianceFees }),
          }
        );

        const data = await response.json();

        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }

        if (!response.ok) {
          throw new Error(data.message || "Could not save appliance fees.");
        }

        selectedBill.applianceFees = data.applianceFees || [];
        selectedBill.totals = data.totals;
        renderBillSummary();
        renderFeeRows();
        showAlert("Appliance fees saved successfully.", true);
      } catch (error) {
        showAlert(error.message || "Could not save appliance fees.");
      } finally {
        saveButton.disabled = selectedBill.reviewStatus === "sent";
        saveButton.textContent = "Save appliance fees";
      }
    });

    (function bindLogout() {
  const _lb = document.getElementById('btn-logout');
  if (_lb && !_lb.dataset.bound) {
    _lb.dataset.bound = 'true';
    _lb.addEventListener('click', () => {
      if (!window.confirm("Are you sure you want to log out?")) return;

      localStorage.removeItem("landladyToken");
      window.location.href = "login.html";
    });
  } else if (!_lb) {
    setTimeout(bindLogout, 200);
  }
})()

    loadBills();
