(function () {
  const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE)
    ? window.APP_CONFIG.API_BASE
    : `${window.location.protocol === "https:" ? "https:" : "http:"}//${window.location.hostname || "localhost"}:5000`;

  const API_URL = `${API_BASE}/api/landlady/reset-password`;

  /* ── DOM Elements ── */
  const $ = (id) => document.getElementById(id);
  const form = $("reset-form");
  const alertBox = $("alert-box");
  const newPasswordInput = $("new-password");
  const confirmPasswordInput = $("confirm-password");
  const submitBtn = $("btn-submit");

  /* ── Reset Code Management ── */
  const urlParams = new URLSearchParams(window.location.search);
  let resetCode = urlParams.get("code") || sessionStorage.getItem("reset_verified_code") || "";
  resetCode = resetCode.trim();

  if (resetCode) {
    sessionStorage.setItem("reset_verified_code", resetCode);
  }

  if (window.location.search) {
    window.history.replaceState({}, "", window.location.pathname);
  }

  /* ── Alert Functions ── */
  function showAlert(msg, isSuccess = false) {
    if (!alertBox) return;
    const icon = isSuccess
      ? `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>`
      : `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>`;
    alertBox.className = `alert ${isSuccess ? "success" : "error"}`;
    alertBox.innerHTML = icon + `<span>${msg}</span>`;
    alertBox.style.display = "flex";
  }

  function hideAlert() {
    if (!alertBox) return;
    alertBox.style.display = "none";
    alertBox.innerHTML = "";
  }

  /* ── Field Error Helpers ── */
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

  /* ── Validation Rules ── */
  function validateNewPassword(val) {
    if (!val) return "Password is required.";
    if (val.length < 8) return "Password must be at least 8 characters long.";
    if (new TextEncoder().encode(val).length > 72) return "Password must be no more than 72 bytes.";
    return null;
  }

  function validateConfirmPassword(password, confirmation) {
    if (!confirmation) return "Please confirm your password.";
    if (password !== confirmation) return "Passwords do not match.";
    return null;
  }

  /* ── Password Visibility Toggle Helper ── */
  function setupPasswordToggle(buttonId, inputId) {
    const btn = $(buttonId);
    const input = $(inputId);
    if (!btn || !input) return;

    btn.addEventListener("click", () => {
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      const icon = btn.querySelector("svg");
      if (icon) {
        icon.innerHTML = isHidden
          ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
          : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
      }
    });
  }

  setupPasswordToggle("toggle-new-pw-btn", "new-password");
  setupPasswordToggle("toggle-confirm-pw-btn", "confirm-password");

  /* ── Real-Time Input Listeners ── */
  if (newPasswordInput) {
    newPasswordInput.addEventListener("focus", () => clearFieldError("new-password"));
    newPasswordInput.addEventListener("blur", () => {
      const err = validateNewPassword(newPasswordInput.value);
      if (err) showFieldError("new-password", err);
      else markFieldValid("new-password");
    });
    newPasswordInput.addEventListener("input", () => {
      clearFieldError("new-password");
      if (confirmPasswordInput && confirmPasswordInput.value) {
        if (newPasswordInput.value === confirmPasswordInput.value) {
          markFieldValid("confirm-password");
        }
      }
    });
  }

  if (confirmPasswordInput) {
    confirmPasswordInput.addEventListener("focus", () => clearFieldError("confirm-password"));
    confirmPasswordInput.addEventListener("blur", () => {
      const err = validateConfirmPassword(newPasswordInput ? newPasswordInput.value : "", confirmPasswordInput.value);
      if (err) showFieldError("confirm-password", err);
      else markFieldValid("confirm-password");
    });
    confirmPasswordInput.addEventListener("input", () => {
      clearFieldError("confirm-password");
      if (newPasswordInput && confirmPasswordInput.value === newPasswordInput.value) {
        markFieldValid("confirm-password");
      }
    });
  }

  /* ── Check if reset code exists on load ── */
  if (!resetCode || !/^\d{6}$/.test(resetCode)) {
    showAlert("No valid reset code was found. Please request a new code to continue.", false);
    if (submitBtn) submitBtn.disabled = true;
  }

  /* ── Form Submission ── */
  if (form) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      hideAlert();

      const password = newPasswordInput ? newPasswordInput.value : "";
      const confirmation = confirmPasswordInput ? confirmPasswordInput.value : "";

      let hasError = false;

      const pwErr = validateNewPassword(password);
      if (pwErr) {
        showFieldError("new-password", pwErr);
        hasError = true;
      } else {
        markFieldValid("new-password");
      }

      const confirmErr = validateConfirmPassword(password, confirmation);
      if (confirmErr) {
        showFieldError("confirm-password", confirmErr);
        hasError = true;
      } else {
        markFieldValid("confirm-password");
      }

      if (hasError) return;

      if (!resetCode || !/^\d{6}$/.test(resetCode)) {
        showAlert("No valid reset code was found. Please request a new code to continue.", false);
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Updating Password...";
      }

      try {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: resetCode, newPassword: password }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Password reset failed. Please try again.");
        }

        showAlert(data.message || "Password updated successfully! Redirecting to login...", true);
        sessionStorage.removeItem("reset_verified_code");

        form.style.display = "none";

        setTimeout(() => {
          window.location.href = "login.html";
        }, 1500);
      } catch (error) {
        showAlert(error.message || "Network error. Please make sure the server is running.", false);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Update Password";
        }
      }
    });
  }
})();
