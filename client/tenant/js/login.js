const API_BASE = window.APP_CONFIG.API_BASE;
const API_URL = `${API_BASE}/api/tenant/auth/login`;
    const GOOGLE_AUTH_URL = `${API_BASE}/api/tenant/auth/google`;
    let recaptchaEnabled = false;
    let recaptchaStatusReady = false;

    /* ── Helpers ── */
    const $ = id => document.getElementById(id);

    function showFieldError(fieldId, errorTextId, message) {
      const field = $(fieldId);
      const errDiv = $(`${fieldId}-error`);
      const errSpan = $(`${fieldId}-error-text`);
      field.classList.add('is-invalid');
      field.classList.remove('is-valid');
      if (errSpan) errSpan.textContent = message;
      errDiv.classList.add('visible');
    }

    function clearFieldError(fieldId) {
      const field = $(fieldId);
      const errDiv = $(`${fieldId}-error`);
      field.classList.remove('is-invalid');
      errDiv.classList.remove('visible');
    }

    function markFieldValid(fieldId) {
      const field = $(fieldId);
      const errDiv = $(`${fieldId}-error`);
      field.classList.remove('is-invalid');
      field.classList.add('is-valid');
      errDiv.classList.remove('visible');
    }

    function showAlert(msg, isSuccess = true) {
      const box = $('alert-box');
      const icon = isSuccess
        ? `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>`
        : `<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>`;
      box.className = `alert ${isSuccess ? 'success' : 'error'}`;
      box.innerHTML = icon + `<span>${msg}</span>`;
    }

    /* ── Identifier validation ── */
    // Requires: local@domain.tld — TLD must be 2+ alpha chars; rejects bare domains like user@gmail
    const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

    function validateIdentifier(value) {
      if (!value) return 'Email address is required.';
      if (!emailRgx.test(value)) {
        return 'Enter a valid email address (e.g. juan@gmail.com).';
      }
      return null;
    }

    /* ── Password validation ── */
    const rules = {
      length: v => v.length >= 6,
      letter: v => /[a-zA-Z]/.test(v),
      numOrSp: v => /[0-9]/.test(v) || /[^a-zA-Z0-9]/.test(v),
    };

    function getStrength(v) {
      const passed = [rules.length(v), rules.letter(v), rules.numOrSp(v)].filter(Boolean).length;
      if (!v) return { score: 0, label: '', color: '' };
      if (passed === 1) return { score: 33, label: 'Weak', color: '#ef4444' };
      if (passed === 2) return { score: 66, label: 'Fair', color: '#f59e0b' };
      return { score: 100, label: 'Strong', color: '#10b981' };
    }

    function validatePassword(value) {
      if (!value) return 'Password is required.';
      return null;
    }

    function updateReqs(value) {
      const setReq = (id, met) => {
        const li = $(id);
        if (!li) return;
        li.classList.toggle('met', met);
        li.querySelector('.req-icon').textContent = met ? 'Γ£ô' : 'Γùï';
      };
      setReq('req-length', rules.length(value));
      setReq('req-letter', rules.letter(value));
      setReq('req-number', rules.numOrSp(value));
    }

    function updateStrengthBar(value) {
      const bar = $('strength-fill');
      const lbl = $('strength-label');
      if (!bar || !lbl) return;
      const { score, label, color } = getStrength(value);
      bar.style.width = score + '%';
      bar.style.background = color;
      lbl.textContent = label;
      lbl.style.color = color;
    }

    /* ── Event listeners ── */
    const identifierInput = $('identifier');
    const passwordInput = $('password');

    // Identifier — validate on blur, clear error on focus
    identifierInput.addEventListener('focus', () => clearFieldError('identifier'));
    identifierInput.addEventListener('blur', () => {
      const err = validateIdentifier(identifierInput.value.trim());
      if (err) showFieldError('identifier', 'identifier-error-text', err);
      else markFieldValid('identifier');
    });
    // Live clear once user starts typing valid
    identifierInput.addEventListener('input', () => {
      if (!validateIdentifier(identifierInput.value.trim())) {
        markFieldValid('identifier');
      }
    });

    // Password — clear error on focus, validate on blur (no strength bar on login)
    passwordInput.addEventListener('focus', () => {
      clearFieldError('password');
    });
    passwordInput.addEventListener('blur', () => {
      const err = validatePassword(passwordInput.value);
      if (err) showFieldError('password', 'password-error-text', err);
      else markFieldValid('password');
    });

    // Toggle password visibility
    $('toggle-pw-btn').addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      $('eye-icon').innerHTML = isHidden
        ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
        : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
    });


    /* ── Auto-fill from register redirect ── */
    const urlParams = new URLSearchParams(window.location.search);
    const registeredEmail = urlParams.get("registered");
    if (registeredEmail) {
      identifierInput.value = registeredEmail;
      showAlert("Registration completed! Please enter your password to log in.", true);
    }

    /* ── Form submit ── */
    async function handleLogin(e) {
      e.preventDefault();
      if (!recaptchaStatusReady) {
        showAlert("Unable to load login security settings. Please refresh the page and try again.", false);
        return;
      }

      const identifier = identifierInput.value.trim();
      const password = passwordInput.value;

      // Run all validations
      let hasError = false;

      const idErr = validateIdentifier(identifier);
      if (idErr) { showFieldError('identifier', 'identifier-error-text', idErr); hasError = true; }
      else markFieldValid('identifier');

      const pwErr = validatePassword(password);
      if (pwErr) { showFieldError('password', 'password-error-text', pwErr); hasError = true; }
      else markFieldValid('password');

      const recaptchaToken = recaptchaEnabled && typeof grecaptcha !== 'undefined'
        ? grecaptcha.getResponse()
        : "";

      if (recaptchaEnabled && !recaptchaToken) {
        $('captcha-error').classList.add('visible');
        hasError = true;
      } else if (recaptchaEnabled) {
        $('captcha-error').classList.remove('visible');
      }

      if (hasError) return;

      const btn = $('btn-submit');
      btn.disabled = true;
      btn.textContent = "Verifying credentials…";

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier, password, recaptchaToken }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Login failed");

        if (data.cutoffNotice && data.cutoffNotice.show) {
          localStorage.setItem('tenant_cutoff_notice', JSON.stringify(data.cutoffNotice));
        } else if (data.cutoffNotice === null) {
          localStorage.setItem('tenant_cutoff_notice', JSON.stringify({ show: false }));
        }

        sessionStorage.setItem("pending_login_email", identifier);
        showAlert(data.message + " Redirecting to verification…", true);
        setTimeout(() => {
          window.location.href = `verify-code.html?identifier=${encodeURIComponent(identifier)}`;
        }, 1200);
      } catch (err) {
        showAlert(err.message, false);
      } finally {
        if (recaptchaEnabled && typeof grecaptcha !== 'undefined') grecaptcha.reset();
        btn.disabled = false;
        btn.textContent = "Log In";
      }
    }

    async function initRecaptcha() {
      try {
        const res = await fetch(`${API_BASE}/api/public/recaptcha-status`);
        if (!res.ok) throw new Error("Could not load reCAPTCHA status.");
        const status = await res.json();
        recaptchaEnabled = status.enabled === true;

        if (!recaptchaEnabled) {
          $("recaptcha-wrap").style.display = "none";
          recaptchaStatusReady = true;
          return;
        }

        const recaptchaSiteKey = status.siteKey || window.APP_CONFIG.RECAPTCHA_SITE_KEY;
        if (!recaptchaSiteKey) {
          showAlert("Set a valid reCAPTCHA site key in Technical Settings.", false);
          $("btn-submit").disabled = true;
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

    /* ── External API: Google Sign-In Integration ── */
    let googleClientId = "";
    let googleAuthEnabled = true;

    async function initGoogleSignIn() {
      try {
        const res = await fetch(`${API_BASE}/api/tenant/auth/google-config`);
        if (res.ok) {
          const cfg = await res.json();
          googleAuthEnabled = cfg.enabled !== false;

          const customBtn = document.getElementById("btn-google-login");
          if (!googleAuthEnabled) {
            if (customBtn) {
              customBtn.style.display = "none";
            }
            return;
          }

          if (cfg.clientId) {
            googleClientId = cfg.clientId;
            if (!window.google || !window.google.accounts) {
              await new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = "https://accounts.google.com/gsi/client";
                script.async = true;
                script.defer = true;
                script.onload = resolve;
                script.onerror = () => reject(new Error("Could not load Google Sign-In."));
                document.head.appendChild(script);
              });
            }
            if (window.google && window.google.accounts) {
              google.accounts.id.initialize({
                client_id: googleClientId,
                callback: handleGoogleCredentialResponse,
              });

              const renderContainer = document.getElementById("g_id_signin_rendered");
              if (renderContainer) {
                google.accounts.id.renderButton(renderContainer, {
                  theme: "outline",
                  size: "large",
                  width: 380,
                  text: "continue_with",
                  shape: "rectangular",
                });
                renderContainer.style.display = "flex";
                if (customBtn) customBtn.style.display = "none";
              }
            }
          }
        }
      } catch (err) {
        console.warn("[GOOGLE GSI INIT]", err.message);
      }
    }

    async function triggerGoogleSignIn() {
      if (googleAuthEnabled === false) {
        showAlert("Google Sign-In is temporarily disabled by the administrator via technical settings.", false);
        return;
      }

      // If client ID is set and Google library loaded, prompt Google One-Tap/selector
      if (googleClientId && window.google && window.google.accounts) {
        google.accounts.id.prompt();
        return;
      }

      showAlert("Google Sign-In is unavailable. Check the server Client ID and its authorized JavaScript origin.", false);
    }

    async function handleGoogleCredentialResponse(response) {
      const btn = document.getElementById("btn-google-login");
      if (btn) btn.disabled = true;
      showAlert("Signing in with Google…", true);

      try {
        if (!response.credential) throw new Error("Google did not return a valid sign-in credential.");

        const res = await fetch(GOOGLE_AUTH_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential: response.credential }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Google Sign-In failed.");

        localStorage.setItem("tenant_token", data.token);
        localStorage.setItem("tenantToken", data.token);
        localStorage.setItem("tenantUser", JSON.stringify(data.tenant));

        showAlert("Google Sign-In successful! Redirecting to dashboard…", true);
        setTimeout(() => {
          window.location.href = "tenant-dashboard.html";
        }, 1000);
      } catch (err) {
        showAlert(err.message, false);
        if (btn) btn.disabled = false;
      }
    }

    window.addEventListener("DOMContentLoaded", () => {
      initRecaptcha();
      initGoogleSignIn();
    });
