const API_BASE = window.APP_CONFIG.API_BASE + "/api/landlady"; const token = localStorage.getItem("landladyToken");

const loading = document.getElementById("loading");
const emptyState = document.getElementById("empty-state");
const content = document.getElementById("content");
const alertBox = document.getElementById("alert-box");
const billSelect = document.getElementById("bill-select");
const lineList = document.getElementById("line-list");
const feeRows = document.getElementById("fee-rows");
const saveButton = document.getElementById("btn-save");
const approveButton = document.getElementById("btn-approve");
const addFeeButton = document.getElementById("btn-add-fee");
const sentWarning = document.getElementById("sent-warning");
const graceInput = document.getElementById("grace-period");
const penaltyInput = document.getElementById("penalty-per-day");
const cutoffInput = document.getElementById("cut-off-date");
const saveSettingsButton = document.getElementById("btn-save-settings");

let bills = [];
let selectedBillId = null;
let reviewBill = null;
const requestedBillId = new URLSearchParams(window.location.search).get("billingId");

function formatPeso(value) {
  const numericValue = Number(value || 0);
  return `₱${numericValue.toLocaleString("en-PH", {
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

function dateOnly(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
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
  const tenant = bill && bill.tenant ? bill.tenant : {};
  const fullName = [tenant.firstName, tenant.lastName].filter(Boolean).join(" ");
  return fullName || "Tenant";
}

function getBillLabel(bill) {
  return `${getTenantName(bill)} — ${formatDate(bill.billingMonth)}`;
}

function getReviewStatusClass(status) {
  const statusBox = document.getElementById("review-status");
  const isSent = status === "sent";
  statusBox.style.background = isSent ? "#fff1f1" : "#fff5e8";
  statusBox.style.color = isSent ? "var(--red)" : "var(--amber)";
}

async function requestJson(path, options = {}) {
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${localStorage.getItem("landladyToken")}`,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 || response.status === 403) {
    localStorage.removeItem("landladyToken");
    window.location.href = "login.html";
    return null;
  }

  if (!response.ok) {
    throw new Error(data.message || "Request failed.");
  }

  return data;
}

function renderBillSelect() {
  billSelect.replaceChildren();

  bills.forEach((bill) => {
    const option = document.createElement("option");
    option.value = bill.id;
    option.textContent = getBillLabel(bill);
    billSelect.append(option);
  });

  if (requestedBillId && bills.some((bill) => bill.id === requestedBillId)) {
    selectedBillId = requestedBillId;
    billSelect.value = selectedBillId;
  } else if (selectedBillId && bills.some((bill) => bill.id === selectedBillId)) {
    billSelect.value = selectedBillId;
  } else if (bills.length > 0) {
    selectedBillId = bills[0].id;
    billSelect.value = selectedBillId;
  }
}

function getLivePenalty() {
  if (!reviewBill) return { amount: 0, daysLate: 0 };

  const graceEnd = new Date(reviewBill.dueDate);
  graceEnd.setDate(graceEnd.getDate() + Number(graceInput.value || 0));

  const now = new Date();
  const daysLate =
    now > graceEnd ? Math.ceil((now - graceEnd) / (1000 * 60 * 60 * 24)) : 0;

  return {
    daysLate,
    amount: daysLate * Number(penaltyInput.value || 0),
  };
}

function getLiveLines() {
  const rent = Number(document.getElementById("rent-amount-input").value || 0);
  const applianceLines = readFeeEditorValues().map((fee) => ({
    type: "appliance",
    label: fee.name || "Appliance fee",
    amount: Number.isFinite(fee.amount) ? fee.amount : 0,
  }));
  const penalty = getLivePenalty();

  const lines = [
    { type: "rent", label: "Rent", amount: rent },
    ...applianceLines,
  ];

  if (penalty.daysLate > 0) {
    lines.push({
      type: "penalty",
      label: `Late payment penalty (${penalty.daysLate} day(s))`,
      amount: penalty.amount,
    });
  }

  return lines;
}

function renderReviewLines() {
  const lines = getLiveLines();
  lineList.replaceChildren();

  lines.forEach((line) => {
    const row = document.createElement("div");
    row.className = "line-row";

    const name = document.createElement("span");
    name.className = "line-name";

    const label = document.createElement("span");
    label.className = "line-name-main";
    label.textContent = line.label || line.type;

    const detail = document.createElement("span");
    detail.className = "line-name-detail";

    if (line.type === "appliance") {
      detail.textContent = "Additional appliance fee";
    } else if (line.type === "rent") {
      detail.textContent = "Water, electricity, and Wi‑Fi included";
    } else {
      detail.textContent = "Calculated at review time";
    }

    name.append(label, detail);

    const amount = document.createElement("span");
    amount.className = "line-amount";
    amount.textContent = formatPeso(line.amount);

    row.append(name, amount);
    lineList.append(row);
  });
}

function renderFeeRows() {
  feeRows.replaceChildren();

  const fees = reviewBill && reviewBill.lines
    ? reviewBill.lines
      .filter((line) => line.type === "appliance")
      .map((line) => ({ name: String(line.label || ""), amount: Number(line.amount) || 0 }))
    : [];

  if (!fees.length) {
    const emptyRow = document.createElement("div");
    emptyRow.className = "state";
    emptyRow.textContent = "No appliance fees added yet.";
    feeRows.append(emptyRow);
    return;
  }

  fees.forEach((fee, index) => {
    const row = document.createElement("div");
    row.className = "fee-row";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = fee.name;
    nameInput.placeholder = "Appliance name";
    nameInput.maxLength = 100;
    nameInput.disabled = false;
    nameInput.setAttribute("aria-label", `Appliance ${index + 1} name`);

    const amountInput = document.createElement("input");
    amountInput.type = "number";
    amountInput.min = "0";
    amountInput.step = "0.01";
    amountInput.value = fee.amount;
    amountInput.setAttribute("aria-label", `Appliance ${index + 1} amount`);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "btn btn-danger";
    removeButton.textContent = "Remove";
    removeButton.disabled = false;
    removeButton.addEventListener("click", () => {
      row.remove();
      updateTotals();
    });

    row.append(nameInput, amountInput, removeButton);
    feeRows.append(row);
  });

  updateTotals();
}

function readFeeEditorValues() {
  return [...feeRows.querySelectorAll(".fee-row")].map((row) => {
    const nameInput = row.querySelector("input[type='text']");
    const amountInput = row.querySelector("input[type='number']");
    return {
      name: nameInput ? nameInput.value.trim() : "",
      amount: amountInput ? Number(amountInput.value) : NaN,
    };
  });
}

function updateTotals() {
  const totalInput = document.getElementById("updated-total");
  const penaltyField = document.getElementById("penalty-amount");
  const lines = getLiveLines();
  const total = lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  const penaltyAmount = lines.find((line) => line.type === "penalty")?.amount || 0;

  totalInput.textContent = formatPeso(total);
  penaltyField.value = formatPeso(penaltyAmount);
  document.getElementById("total-due").textContent = formatPeso(total);
  renderReviewLines();
}

function renderReviewSummary() {
  const bill = reviewBill;
  if (!bill) return;

  document.getElementById("tenant-name").textContent = getTenantName({ tenant: bill.tenant });
  document.getElementById("billing-month").textContent = formatDate(bill.billingMonth);
  document.getElementById("due-date").textContent = formatDate(bill.dueDate);
  document.getElementById("total-due").textContent = formatPeso(bill.totals?.total || 0);
  document.getElementById("review-status").textContent = bill.reviewStatus || "draft";
  document.getElementById("rent-amount-input").value = Number(bill.totals?.rent || 0);
  document.getElementById("penalty-amount").value = formatPeso(bill.penalty?.amount || 0);
  getReviewStatusClass(bill.reviewStatus || "draft");

  const isSent = bill.reviewStatus === "sent";
  // Unlocked for repeated testing: controls remain active
  saveButton.disabled = false;
  approveButton.disabled = false;
  addFeeButton.disabled = false;
  sentWarning.hidden = !isSent;
}

function renderSelectedBill() {
  const bill = bills.find((item) => item.id === selectedBillId);
  if (!bill) return;

  document.getElementById("tenant-name").textContent = getTenantName(bill);
  document.getElementById("billing-month").textContent = formatDate(bill.billingMonth);
  document.getElementById("due-date").textContent = formatDate(bill.dueDate);
  document.getElementById("total-due").textContent = formatPeso(bill.totals?.subtotal || 0);
}

async function loadSettings(billId) {
  try {
    const data = await requestJson(`/billing/${billId}/settings`);
    if (!data) return;
    graceInput.value = data.bill.gracePeriodDays;
    penaltyInput.value = data.bill.penaltyPerDay;
    cutoffInput.value = dateOnly(data.bill.cutOffDate);
    updateTotals();
  } catch (error) {
    showAlert(error.message || "Unable to load billing settings.");
  }
}

async function loadReview(billId) {
  try {
    const data = await requestJson(`/billing/${billId}/review`);
    if (!data) return;

    reviewBill = data.bill;
    renderReviewSummary();
    renderReviewLines();
    renderFeeRows();
    updateTotals();
    await loadSettings(billId);
  } catch (error) {
    showAlert(error.message || "Unable to load the bill review.");
  }
}

async function loadBills() {
  if (!localStorage.getItem("landladyToken")) {
    window.location.href = "login.html";
    return;
  }

  try {
    const data = await requestJson("/billing");
    if (!data) return;

    bills = data.bills || [];
    loading.hidden = true;

    if (bills.length === 0) {
      emptyState.hidden = false;
      content.hidden = true;
      return;
    }

    content.hidden = false;
    emptyState.hidden = true;
    renderBillSelect();
    selectedBillId = billSelect.value || bills[0].id;
    await loadReview(selectedBillId);
  } catch (error) {
    loading.hidden = true;
    showAlert(error.message || "Could not load billing records.");
  }
}

billSelect.addEventListener("change", async () => {
  selectedBillId = billSelect.value;
  clearAlert();
  await loadReview(selectedBillId);
});

addFeeButton.addEventListener("click", () => {

  const row = document.createElement("div");
  row.className = "fee-row";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.placeholder = "Appliance name";
  nameInput.maxLength = 100;
  nameInput.setAttribute("aria-label", "New appliance fee");

  const amountInput = document.createElement("input");
  amountInput.type = "number";
  amountInput.min = "0";
  amountInput.step = "0.01";
  amountInput.value = 100; // default, editable
  amountInput.setAttribute("aria-label", "New appliance fee amount");

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "btn btn-danger";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => {
    row.remove();
    updateTotals();
  });

  row.append(nameInput, amountInput, removeButton);
  feeRows.append(row);
  updateTotals();
});

document.getElementById("rent-amount-input").addEventListener("input", updateTotals);
feeRows.addEventListener("input", updateTotals);
graceInput.addEventListener("input", updateTotals);
penaltyInput.addEventListener("input", updateTotals);

saveSettingsButton.addEventListener("click", async () => {
  if (!selectedBillId) return;

  clearAlert();
  saveSettingsButton.disabled = true;
  saveSettingsButton.textContent = "Saving…";

  try {
    const response = await requestJson(`/billing/${selectedBillId}/settings`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        gracePeriodDays: Number(graceInput.value),
        penaltyPerDay: Number(penaltyInput.value),
        cutOffDate: cutoffInput.value || null,
      }),
    });

    if (!response) return;

    showAlert("Billing settings saved.", true);
    await loadReview(selectedBillId);
  } catch (error) {
    showAlert(error.message || "Could not save billing settings.");
  } finally {
    saveSettingsButton.disabled = false;
    saveSettingsButton.textContent = "Save billing settings";
  }
});

saveButton.addEventListener("click", async () => {
  if (!selectedBillId || !reviewBill) return;

  clearAlert();
  const rentAmount = Number(document.getElementById("rent-amount-input").value || 0);
  const applianceFees = readFeeEditorValues();

  if (applianceFees.some((fee) => !fee.name)) {
    showAlert("Each appliance fee must have a name.");
    return;
  }

  if (applianceFees.some((fee) => !Number.isFinite(fee.amount) || fee.amount < 0)) {
    showAlert("Each appliance fee amount must be a number of 0 or more.");
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Saving…";

  try {
    const response = await requestJson(`/billing/${selectedBillId}/review`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        rentAmount,
        applianceFees,
      }),
    });

    if (!response) return;

    showAlert("Bill review updated successfully.", true);
    await loadReview(selectedBillId);
  } catch (error) {
    showAlert(error.message || "Could not save the review.");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save review";
  }
});

approveButton.addEventListener("click", async () => {
  if (!selectedBillId) return;

  const confirmed = window.confirm("Approve and send this bill to the tenant?");
  if (!confirmed) return;

  clearAlert();
  approveButton.disabled = true;
  approveButton.textContent = "Sending…";

  try {
    const response = await requestJson(`/billing/${selectedBillId}/approve-send`, {
      method: "POST",
    });

    if (!response) return;

    showAlert("Bill approved and sent to the tenant.", true);
    await loadBills();
    await loadReview(selectedBillId);
  } catch (error) {
    showAlert(error.message || "Could not approve and send the bill.");
  } finally {
    approveButton.disabled = false;
    approveButton.textContent = "Approve & send";
  }
});

const resetDraftButton = document.getElementById("btn-reset-draft");
if (resetDraftButton) {
  resetDraftButton.addEventListener("click", async () => {
    if (!selectedBillId) return;

    const confirmed = window.confirm("Reset this bill back to draft status so you can test the entire workflow again?");
    if (!confirmed) return;

    clearAlert();
    resetDraftButton.disabled = true;
    resetDraftButton.textContent = "Resetting…";

    try {
      const response = await requestJson(`/billing/${selectedBillId}/reset-draft`, {
        method: "POST",
      });

      if (!response) return;

      showAlert("Bill reset to draft status successfully! All features are ready for fresh testing.", true);
      await loadBills();
      await loadReview(selectedBillId);
    } catch (error) {
      showAlert(error.message || "Could not reset the bill.");
    } finally {
      resetDraftButton.disabled = false;
      resetDraftButton.textContent = "↺ Reset to Draft";
    }
  });
}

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