const API_URL = `${window.APP_CONFIG.API_BASE}/api/tenant/auth/register`;

    /* ─────────────────── Helpers ─────────────────── */
    const $ = id => document.getElementById(id);

    function showFieldError(fieldId, message) {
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

    /* ─────────────────── Validation rules ─────────────────── */
    // Requires local@domain.tld — TLD must be 2+ alpha chars; rejects bare domains like user@gmail
    const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

    function validateName(value, label) {
      if (!value) return `${label} is required.`;
      if (value.length < 2) return `${label} must be at least 2 characters.`;
      if (!/^[a-zA-ZÀ-ÿ\s'\-]+$/.test(value)) return `${label} contains invalid characters.`;
      return null;
    }

    function validateEmail(value) {
      if (!value) return 'Email address is required.';
      if (!emailRgx.test(value)) return 'Enter a valid email address (e.g. juan@gmail.com).';
      return null;
    }

    const pwRules = {
      length:  v => v.length >= 6,
      letter:  v => /[a-zA-Z]/.test(v),
      numOrSp: v => /[0-9]/.test(v) || /[^a-zA-Z0-9]/.test(v),
    };

    function validatePassword(value) {
      if (!value) return 'Password is required.';
      if (!pwRules.length(value))  return 'Password must be at least 6 characters.';
      if (!pwRules.letter(value))  return 'Password must contain at least one letter.';
      if (!pwRules.numOrSp(value)) return 'Password must contain a number or special character.';
      return null;
    }

    /* ─────────────────── Strength bar ─────────────────── */
    function getStrength(v) {
      const passed = [pwRules.length(v), pwRules.letter(v), pwRules.numOrSp(v)].filter(Boolean).length;
      if (!v) return { score: 0, label: '', color: '' };
      if (passed === 1) return { score: 33,  label: 'Weak',   color: '#ef4444' };
      if (passed === 2) return { score: 66,  label: 'Fair',   color: '#f59e0b' };
      return               { score: 100, label: 'Strong', color: '#10b981' };
    }

    function updateStrengthBar(value) {
      const { score, label, color } = getStrength(value);
      $('strength-fill').style.width = score + '%';
      $('strength-fill').style.background = color;
      $('strength-label').textContent = label;
      $('strength-label').style.color = color;
    }

    function updateReqs(value) {
      const setReq = (id, met) => {
        const li = $(id);
        li.classList.toggle('met', met);
        li.querySelector('.req-icon').textContent = met ? '✓' : '○';
      };
      setReq('req-length', pwRules.length(value));
      setReq('req-letter', pwRules.letter(value));
      setReq('req-number', pwRules.numOrSp(value));
    }

    /* ─────────────────── Event listeners ─────────────────── */
    function attachNameListeners(id, label) {
      const input = $(id);
      input.addEventListener('focus', () => clearFieldError(id));
      input.addEventListener('blur', () => {
        const err = validateName(input.value.trim(), label);
        if (err) showFieldError(id, err);
        else markFieldValid(id);
      });
      input.addEventListener('input', () => {
        if (!validateName(input.value.trim(), label)) markFieldValid(id);
        else input.classList.remove('is-valid');
      });
    }
    attachNameListeners('first-name', 'First Name');
    attachNameListeners('last-name',  'Last Name');

    const emailInput    = $('email');
    const passwordInput = $('password');

    emailInput.addEventListener('focus', () => clearFieldError('email'));
    emailInput.addEventListener('blur', () => {
      const err = validateEmail(emailInput.value.trim());
      if (err) showFieldError('email', err);
      else markFieldValid('email');
    });
    emailInput.addEventListener('input', () => {
      if (!validateEmail(emailInput.value.trim())) markFieldValid('email');
      else emailInput.classList.remove('is-valid');
    });

    passwordInput.addEventListener('focus', () => {
      $('pw-reqs').classList.add('visible');
      $('strength-bar-wrap').classList.add('visible');
      clearFieldError('password');
    });
    passwordInput.addEventListener('input', () => {
      const v = passwordInput.value;
      updateReqs(v);
      updateStrengthBar(v);
      if (!validatePassword(v)) markFieldValid('password');
      else passwordInput.classList.remove('is-valid');
    });
    passwordInput.addEventListener('blur', () => {
      const err = validatePassword(passwordInput.value);
      if (err) showFieldError('password', err);
      else markFieldValid('password');
    });

    // Show/hide password toggle
    $('toggle-pw-btn').addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      $('eye-icon').innerHTML = isHidden
        ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`
        : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
    });

    /* ─────────────────── Form submit ─────────────────── */
    async function handleRegister(e) {
      e.preventDefault();

      const firstName = $('first-name').value.trim();
      const lastName  = $('last-name').value.trim();
      const email     = emailInput.value.trim();
      const password  = passwordInput.value;

      // Validate all fields
      let hasError = false;

      const fnErr = validateName(firstName, 'First Name');
      if (fnErr) { showFieldError('first-name', fnErr); hasError = true; }
      else markFieldValid('first-name');

      const lnErr = validateName(lastName, 'Last Name');
      if (lnErr) { showFieldError('last-name', lnErr); hasError = true; }
      else markFieldValid('last-name');

      const emErr = validateEmail(email);
      if (emErr) { showFieldError('email', emErr); hasError = true; }
      else markFieldValid('email');

      const pwErr = validatePassword(password);
      if (pwErr) { showFieldError('password', pwErr); hasError = true; }
      else markFieldValid('password');

      if (hasError) return;

      const btn = $('btn-submit');
      btn.disabled = true;
      btn.textContent = "Registering…";

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ firstName, lastName, email, password }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Registration failed");

        showAlert(data.message + " Redirecting to login…", true);
        setTimeout(() => {
          window.location.href = `login.html?registered=${encodeURIComponent(email)}`;
        }, 1500);
      } catch (err) {
        showAlert(err.message, false);
      } finally {
        btn.disabled = false;
        btn.textContent = "Register Account";
      }
    }
