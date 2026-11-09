(function () {
  const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE)
    ? window.APP_CONFIG.API_BASE
    : `${window.location.protocol === "https:" ? "https:" : "http:"}//${window.location.hostname || "localhost"}:5000`;

  const VERIFY_API = `${API_BASE}/api/tenant/auth/verify-otp`;
  const RESEND_API = `${API_BASE}/api/tenant/auth/resend-otp`;

  let resendCountdownTimer = null;
  let countdownSeconds = 0;

  // DOM Elements
  const alertBox = document.getElementById("alert-box");
  const emailInput = document.getElementById("identifier");
  const emailBadge = document.getElementById("email-badge-wrap");
  const emailFieldWrap = document.getElementById("email-field-wrap");
  const displayEmail = document.getElementById("display-email");
  const hiddenOtp = document.getElementById("otp");
  const submitBtn = document.getElementById("btn-submit");
  const resendBtn = document.getElementById("btn-resend");
  const resendTimerEl = document.getElementById("resend-countdown");
  const otpInputs = Array.from(document.querySelectorAll("[data-otp-digit]"));

  /* ── 1. Initialize Email from URL / Storage ── */
  const urlParams = new URLSearchParams(window.location.search);
  const identifierParam = urlParams.get("identifier") || urlParams.get("email") || sessionStorage.getItem("pending_login_email") || "";

  if (identifierParam.trim()) {
    emailInput.value = identifierParam.trim();
    if (displayEmail) displayEmail.textContent = identifierParam.trim();
    if (emailBadge) emailBadge.style.display = "flex";
    if (emailFieldWrap) emailFieldWrap.style.display = "none";
  } else {
    if (emailBadge) emailBadge.style.display = "none";
    if (emailFieldWrap) emailFieldWrap.style.display = "block";
    emailInput.focus();
  }

  /* ── 2. Toggle Email Editing ── */
  window.toggleEmailEdit = function () {
    if (emailFieldWrap.style.display === "none") {
      emailFieldWrap.style.display = "block";
      if (emailBadge) emailBadge.style.display = "none";
      emailInput.focus();
      emailInput.select();
    } else {
      if (emailInput.value.trim()) {
        if (displayEmail) displayEmail.textContent = emailInput.value.trim();
        emailFieldWrap.style.display = "none";
        if (emailBadge) emailBadge.style.display = "flex";
        if (otpInputs[0]) otpInputs[0].focus();
      }
    }
  };

  if (emailInput) {
    emailInput.addEventListener("input", () => {
      if (displayEmail) displayEmail.textContent = emailInput.value.trim() || "example@gmail.com";
    });
  }

  /* ── 3. Alert Helpers ── */
  function showAlert(msg, isSuccess = false) {
    if (!alertBox) return;
    alertBox.className = `tenant-auth__alert ${isSuccess ? "success" : "error"}`;
    alertBox.textContent = msg;
    alertBox.hidden = false;
    alertBox.style.display = "block";
  }

  function hideAlert() {
    if (!alertBox) return;
    alertBox.hidden = true;
    alertBox.style.display = "none";
    alertBox.textContent = "";
  }

  /* ── 4. 6-Digit OTP Input Controller ── */
  function syncOtpValue() {
    const code = otpInputs.map(input => input.value).join("");
    if (hiddenOtp) hiddenOtp.value = code;

    otpInputs.forEach(input => {
      if (input.value) {
        input.classList.add("is-filled");
      } else {
        input.classList.remove("is-filled");
      }
    });

    return code;
  }

  otpInputs.forEach((input, index) => {
    // Input Event: typing a digit
    input.addEventListener("input", (e) => {
      hideAlert();
      clearErrorStyles();

      const rawVal = e.target.value.replace(/\D/g, "");
      
      if (!rawVal) {
        e.target.value = "";
        syncOtpValue();
        return;
      }

      // If user pasted or typed multiple digits in one box
      if (rawVal.length > 1) {
        distributeDigits(rawVal, index);
        return;
      }

      e.target.value = rawVal;
      const fullCode = syncOtpValue();

      // Auto-advance to next input
      if (index < otpInputs.length - 1) {
        otpInputs[index + 1].focus();
        otpInputs[index + 1].select();
      } else if (fullCode.length === 6) {
        // Auto-verify when 6th digit is entered
        submitBtn.focus();
        handleVerifyOtp();
      }
    });

    // Keydown Event: handle Backspace and Arrow keys
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace") {
        if (!input.value && index > 0) {
          e.preventDefault();
          otpInputs[index - 1].value = "";
          otpInputs[index - 1].focus();
          syncOtpValue();
        } else {
          input.value = "";
          syncOtpValue();
        }
      } else if (e.key === "ArrowLeft" && index > 0) {
        e.preventDefault();
        otpInputs[index - 1].focus();
        otpInputs[index - 1].select();
      } else if (e.key === "ArrowRight" && index < otpInputs.length - 1) {
        e.preventDefault();
        otpInputs[index + 1].focus();
        otpInputs[index + 1].select();
      }
    });

    // Paste Event: handle pasting full 6-digit code
    input.addEventListener("paste", (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData).getData("text");
      const digits = pasted.replace(/\D/g, "");
      if (digits) {
        distributeDigits(digits, index);
      }
    });

    // Select text on focus for effortless overwrite
    input.addEventListener("focus", () => {
      input.select();
    });
  });

  function distributeDigits(digits, startIndex = 0) {
    const chars = digits.split("");
    let curIndex = startIndex;

    for (let i = 0; i < chars.length && curIndex < otpInputs.length; i++) {
      otpInputs[curIndex].value = chars[i];
      curIndex++;
    }

    const fullCode = syncOtpValue();

    if (curIndex < otpInputs.length) {
      otpInputs[curIndex].focus();
    } else {
      otpInputs[otpInputs.length - 1].focus();
      if (fullCode.length === 6) {
        handleVerifyOtp();
      }
    }
  }

  function clearErrorStyles() {
    otpInputs.forEach(inp => inp.classList.remove("is-error"));
  }

  function markErrorStyles() {
    otpInputs.forEach(inp => inp.classList.add("is-error"));
  }

  // Auto-focus first empty OTP digit if email is ready
  setTimeout(() => {
    if (emailInput && emailInput.value.trim() && otpInputs[0]) {
      otpInputs[0].focus();
    }
  }, 200);

  /* ── 5. Form Submission (Verify OTP) ── */
  window.handleVerifyOtp = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    hideAlert();
    clearErrorStyles();

    const identifier = (emailInput ? emailInput.value : "").trim();
    const otp = syncOtpValue();

    if (!identifier) {
      showAlert("Please enter your registered email address.", false);
      if (emailFieldWrap) emailFieldWrap.style.display = "block";
      if (emailBadge) emailBadge.style.display = "none";
      if (emailInput) emailInput.focus();
      return;
    }

    if (!otp || otp.length < 6) {
      showAlert("Please enter the complete 6-digit verification code.", false);
      markErrorStyles();
      // Focus first empty box
      const firstEmpty = otpInputs.find(inp => !inp.value) || otpInputs[0];
      if (firstEmpty) firstEmpty.focus();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = "<span>Verifying code…</span>";
    }

    try {
      const res = await fetch(VERIFY_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, otp }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Invalid or expired verification code.");
      }

      showAlert("Verification successful! Redirecting to your dashboard…", true);

      // Store tokens for persistence across both keys
      if (data.token) {
        localStorage.setItem("tenant_token", data.token);
        localStorage.setItem("tenantToken", data.token);
      }
      if (data.tenant) {
        localStorage.setItem("tenantUser", JSON.stringify(data.tenant));
      }

      // Clear pending email
      sessionStorage.removeItem("pending_login_email");

      // Redirect after smooth confirmation
      setTimeout(() => {
        window.location.href = "tenant-dashboard.html";
      }, 1000);
    } catch (err) {
      showAlert(err.message || "Verification failed. Please try again.", false);
      markErrorStyles();
      if (otpInputs[0]) {
        otpInputs[0].focus();
        otpInputs[0].select();
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Verify & Log In";
      }
    }
  };

  /* ── 6. Resend Code Handler ── */
  window.handleResendOtp = async function () {
    const identifier = (emailInput ? emailInput.value : "").trim();

    if (!identifier) {
      showAlert("Please enter your email address to receive a new code.", false);
      if (emailFieldWrap) emailFieldWrap.style.display = "block";
      if (emailBadge) emailBadge.style.display = "none";
      if (emailInput) emailInput.focus();
      return;
    }

    if (resendBtn) {
      resendBtn.disabled = true;
      resendBtn.textContent = "Sending…";
    }

    try {
      const res = await fetch(RESEND_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Failed to resend verification code.");
      }

      showAlert(data.message || `A new code was sent to ${identifier}.`, true);

      // Clear existing inputs and focus first digit
      otpInputs.forEach(inp => {
        inp.value = "";
        inp.classList.remove("is-filled", "is-error");
      });
      syncOtpValue();
      if (otpInputs[0]) otpInputs[0].focus();

      // Start 60-second cooldown timer
      startResendCountdown(60);
    } catch (err) {
      showAlert(err.message || "Failed to resend code. Please try again later.", false);
      if (resendBtn) {
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend code";
      }
    }
  };

  function startResendCountdown(seconds) {
    countdownSeconds = seconds;
    if (resendCountdownTimer) clearInterval(resendCountdownTimer);

    if (resendBtn) resendBtn.style.display = "none";
    if (resendTimerEl) {
      resendTimerEl.style.display = "inline";
      resendTimerEl.textContent = `(Resend in ${countdownSeconds}s)`;
    }

    resendCountdownTimer = setInterval(() => {
      countdownSeconds--;
      if (countdownSeconds <= 0) {
        clearInterval(resendCountdownTimer);
        resendCountdownTimer = null;
        if (resendBtn) {
          resendBtn.style.display = "inline";
          resendBtn.disabled = false;
          resendBtn.textContent = "Resend code";
        }
        if (resendTimerEl) resendTimerEl.style.display = "none";
      } else {
        if (resendTimerEl) {
          resendTimerEl.textContent = `(Resend in ${countdownSeconds}s)`;
        }
      }
    }, 1000);
  }

  /* ── 7. T-012: Cut-off Notice Display (Near deadline: <= 5 days before cut-off) ── */
  try {
    const savedCutoff = localStorage.getItem("tenant_cutoff_notice");
    const cutoffData = savedCutoff ? JSON.parse(savedCutoff) : null;
    const cBanner = document.getElementById("verify-cutoff-banner");

    // Only appear when the deadline of billing is near (5 days or less before cut-off, or already past cut-off)
    const isNearCutoff = cutoffData &&
      cutoffData.show === true &&
      cutoffData.daysLeft !== null &&
      cutoffData.daysLeft !== undefined &&
      Number(cutoffData.daysLeft) <= 5;

    if (isNearCutoff && cBanner) {
      const titleEl = document.getElementById("verify-cutoff-title-text");
      const msgEl = document.getElementById("verify-cutoff-msg");
      const amtEl = document.getElementById("verify-cutoff-amount");
      const days = Number(cutoffData.daysLeft);

      if (titleEl) {
        titleEl.textContent = days < 0
          ? "Urgent: Service Cut-off Date Passed"
          : days === 0
          ? "Urgent: Cut-off Deadline is Today"
          : "Upcoming Cut-off Notice";
      }

      if (msgEl) {
        if (cutoffData.cutOffDate) {
          const d = new Date(cutoffData.cutOffDate);
          const dateStr = d.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
          const daysText = days < 0
            ? `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} past cut-off`
            : days === 0
            ? "Deadline is today"
            : `${days} day${days === 1 ? "" : "s"} left`;
          msgEl.textContent = `Cut-off date: ${dateStr} · ${daysText}`;
        } else if (cutoffData.message) {
          msgEl.textContent = cutoffData.message;
        }
      }

      if (amtEl && cutoffData.amountDue != null) {
        amtEl.textContent = `Amount due: ₱${Number(cutoffData.amountDue).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;
      }

      cBanner.hidden = false;
      cBanner.style.display = "flex";
    } else if (cBanner) {
      cBanner.hidden = true;
      cBanner.style.display = "none";
    }
  } catch (_) {
    localStorage.removeItem("tenant_cutoff_notice");
    const cBanner = document.getElementById("verify-cutoff-banner");
    if (cBanner) {
      cBanner.hidden = true;
      cBanner.style.display = "none";
    }
  }
})();
