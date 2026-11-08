// The exact route from landladyPasswordReset.js, mounted under /api/landlady in index.js
const API_URL = `${window.APP_CONFIG.API_BASE}/api/landlady/forgot-password`;

/* ── DOM Elements ── */
const $ = (id) => document.getElementById(id);

/* ── Inline Field Validation Helpers ── */
function showFieldError(fieldId, message) {
  const field = $(fieldId);
  const errDiv = $(`${fieldId}-error`);
  const errSpan = $(`${fieldId}-error-text`);
  if (field) {
    field.classList.add("is-invalid");
    field.classList.remove("is-valid");
  }
  if (errSpan) errSpan.textContent = message;
  if (errDiv) errDiv.classList.add("visible");
}

function clearFieldError(fieldId) {
  const field = $(fieldId);
  const errDiv = $(`${fieldId}-error`);
  if (field) field.classList.remove("is-invalid");
  if (errDiv) errDiv.classList.remove("visible");
}

function markFieldValid(fieldId) {
  const field = $(fieldId);
  const errDiv = $(`${fieldId}-error`);
  if (field) {
    field.classList.remove("is-invalid");
    field.classList.add("is-valid");
  }
  if (errDiv) errDiv.classList.remove("visible");
}

function showAlert(msg, isSuccess = true) {
  const box = $("alert-box");
  if (!box) return;
  const icon = isSuccess
    ? `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>`;
  box.className = `alert ${isSuccess ? "success" : "error"}`;
  box.innerHTML = icon + `<span>${msg}</span>`;
  box.style.display = "flex";
}

/* ── Validation Rules ── */
const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

function validateEmail(val) {
  if (!val) return "Email address is required.";
  if (!emailRgx.test(val)) return "Please enter a valid email address (e.g. emerita@example.com).";
  return null;
}

/* ── Form Submit ── */
async function handleForgotPassword(e) {
  e.preventDefault(); // stop the page from reloading
  const btn = $("btn-submit");
  const identifierInput = $("identifier");
  const identifier = identifierInput ? identifierInput.value.trim() : "";

  // Validate email
  const emailErr = validateEmail(identifier);
  if (emailErr) {
    showFieldError("identifier", emailErr);
    return;
  }
  markFieldValid("identifier");

  btn.disabled = true; // prevent double-clicks
  btn.textContent = "Sending reset code...";

  const box = $("alert-box");
  if (box) {
    box.className = "alert";
    box.innerHTML = "";
    box.style.display = "none";
  }

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // the route reads req.body.identifier, so the key MUST be "identifier"
      body: JSON.stringify({ identifier }),
    });

    // The rate limiter might not reply with JSON, so parse safely
    let data = {};
    try {
      data = await res.json();
    } catch (_) {}

    if (!res.ok) {
      throw new Error(
        data.message ||
          (res.status === 429
            ? "Too many attempts. Please wait a few minutes and try again."
            : "Something went wrong. Please try again.")
      );
    }

    sessionStorage.setItem("pending_reset_email", identifier);
    showAlert(data.message || "If an account exists with this email, a verification code has been sent.", true);
    setTimeout(() => {
      window.location.href = `verify-reset-code.html?email=${encodeURIComponent(identifier)}`;
    }, 1500);
  } catch (err) {
    showAlert(err.message || "Unable to process your request. Please try again.", false);
  } finally {
    btn.disabled = false; // always re-enable the button
    btn.textContent = "Send Reset Code";
  }
}

/* ── Setup Event Listeners on DOM Ready ── */
window.addEventListener("DOMContentLoaded", () => {
  const identifierInput = $("identifier");
  if (identifierInput) {
    identifierInput.addEventListener("focus", () => clearFieldError("identifier"));
    identifierInput.addEventListener("blur", () => {
      const err = validateEmail(identifierInput.value.trim());
      if (err) showFieldError("identifier", err);
      else markFieldValid("identifier");
    });
    identifierInput.addEventListener("input", () => {
      if (!validateEmail(identifierInput.value.trim())) markFieldValid("identifier");
    });
  }
});
