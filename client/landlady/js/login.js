const API_BASE = window.APP_CONFIG.API_BASE;
const API_URL = `${API_BASE}/api/landlady/login`;
let recaptchaEnabled = false;
let recaptchaStatusReady = false;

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

function validatePassword(val) {
  if (!val) return "Password is required.";
  return null;
}

/* ── reCAPTCHA Initialization ── */
async function initRecaptcha() {
  try {
    const res = await fetch(`${API_BASE}/api/public/recaptcha-status`);
    if (!res.ok) throw new Error("Could not load reCAPTCHA status.");
    const status = await res.json();
    recaptchaEnabled = status.enabled === true;

    if (!recaptchaEnabled) {
      const wrap = $("recaptcha-wrap");
      if (wrap) wrap.style.display = "none";
      recaptchaStatusReady = true;
      return;
    }

    const recaptchaSiteKey = status.siteKey || window.APP_CONFIG.RECAPTCHA_SITE_KEY;
    if (!recaptchaSiteKey) {
      showAlert("Set a valid reCAPTCHA site key in Technical Settings.", false);
      const submit = $("btn-submit");
      if (submit) submit.disabled = true;
      return;
    }
    document.querySelectorAll(".g-recaptcha").forEach((widget) => {
      widget.setAttribute("data-sitekey", recaptchaSiteKey);
    });
    recaptchaStatusReady = true;

    const script = document.createElement("script");
    script.src = "https://www.google.com/recaptcha/api.js";
    script.async = true;
    script.defer = true;
    script.onerror = () => showAlert("Could not load reCAPTCHA. Check your network and site key.", false);
    document.head.appendChild(script);
  } catch (err) {
    console.error("[RECAPTCHA STATUS]", err);
    showAlert("Unable to load login security settings. Please refresh the page and try again.", false);
  }
}

/* ── Form Submit ── */
async function handleLogin(e) {
  e.preventDefault();
  if (!recaptchaStatusReady) {
    showAlert("Unable to load login security settings. Please refresh the page and try again.", false);
    return;
  }

  const emailInput = $("email");
  const passwordInput = $("password");
  const email = emailInput ? emailInput.value.trim() : "";
  const password = passwordInput ? passwordInput.value : "";

  // Validate fields
  let hasError = false;
  const emailErr = validateEmail(email);
  if (emailErr) {
    showFieldError("email", emailErr);
    hasError = true;
  } else {
    markFieldValid("email");
  }

  const pwErr = validatePassword(password);
  if (pwErr) {
    showFieldError("password", pwErr);
    hasError = true;
  } else {
    markFieldValid("password");
  }

  if (hasError) return;

  // ── Enforce reCAPTCHA Verification ───────────────────────────────────────
  const recaptchaToken = recaptchaEnabled && typeof grecaptcha !== "undefined"
    ? grecaptcha.getResponse()
    : "";
  if (recaptchaEnabled && !recaptchaToken) {
    showAlert("Please complete the reCAPTCHA verification by checking 'I'm not a robot'.", false);
    return;
  }

  const btn = $("btn-submit");
  btn.disabled = true;
  btn.textContent = "Authenticating...";

  const box = $("alert-box");
  box.className = "alert";
  box.innerHTML = "";
  box.style.display = "none";

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, recaptchaToken }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Login failed");

    // Save token to localStorage for authenticated requests
    localStorage.setItem("landladyToken", data.token);

    showAlert((data.message || "Login successful!") + " Redirecting to dashboard...", true);

    // Redirect to admin dashboard
    setTimeout(() => {
      window.location.href = `dashboard.html`;
    }, 1000);
  } catch (err) {
    showAlert(err.message, false);
    if (recaptchaEnabled && typeof grecaptcha !== "undefined") grecaptcha.reset();
  } finally {
    btn.disabled = false;
    btn.textContent = "Log In to Dashboard";
  }
}

/* ── Setup Event Listeners on DOM Ready ── */
window.addEventListener("DOMContentLoaded", () => {
  initRecaptcha();

  const emailInput = $("email");
  const passwordInput = $("password");

  if (emailInput) {
    emailInput.addEventListener("focus", () => clearFieldError("email"));
    emailInput.addEventListener("blur", () => {
      const err = validateEmail(emailInput.value.trim());
      if (err) showFieldError("email", err);
      else markFieldValid("email");
    });
    emailInput.addEventListener("input", () => {
      if (!validateEmail(emailInput.value.trim())) markFieldValid("email");
    });
  }

  if (passwordInput) {
    passwordInput.addEventListener("focus", () => clearFieldError("password"));
    passwordInput.addEventListener("blur", () => {
      const err = validatePassword(passwordInput.value);
      if (err) showFieldError("password", err);
      else markFieldValid("password");
    });
  }

  // Password visibility toggle
  const toggleBtn = $("toggle-pw-btn");
  if (toggleBtn && passwordInput) {
    toggleBtn.addEventListener("click", () => {
      const eyeIcon = $("eye-icon");
      const isHidden = passwordInput.type === "password";
      passwordInput.type = isHidden ? "text" : "password";
      if (eyeIcon) {
        eyeIcon.innerHTML = isHidden
          ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
          : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
      }
    });
  }
});
