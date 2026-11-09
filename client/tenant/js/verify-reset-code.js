(function () {
  const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE)
    ? window.APP_CONFIG.API_BASE
    : `${window.location.protocol === "https:" ? "https:" : "http:"}//${window.location.hostname || "localhost"}:5000`;

  const API_URL = `${API_BASE}/api/tenant/auth/verify-reset-code`;

  // Elements
  const alertBox = document.getElementById("alert-box");
  const hiddenToken = document.getElementById("token") || document.getElementById("reset-token");
  const submitBtn = document.getElementById("btn-submit");
  const emailBadge = document.getElementById("email-badge");
  const sentEmailEl = document.getElementById("sent-email") || document.getElementById("user-email-display");
  const otpInputs = Array.from(
    document.querySelectorAll("#otp-inputs input, .otp-digit, [data-digit], [data-index]")
  );

  /* ── 1. Check for Passed Email ── */
  const urlParams = new URLSearchParams(window.location.search);
  const emailParam = urlParams.get("email") || sessionStorage.getItem("pending_reset_email") || "";

  if (emailParam && emailBadge && sentEmailEl) {
    sentEmailEl.textContent = emailParam.trim();
    emailBadge.style.display = "flex";
  }

  /* ── 2. Alert Functions ── */
  function showAlert(msg, isSuccess = false) {
    if (!alertBox) return;
    alertBox.className = `alert ${isSuccess ? "success" : "error"}`;
    alertBox.textContent = msg;
    alertBox.style.display = "block";
  }

  function hideAlert() {
    if (!alertBox) return;
    alertBox.style.display = "none";
    alertBox.textContent = "";
  }

  /* ── 3. OTP Digits Controller ── */
  function syncCodeValue() {
    const code = otpInputs.map(input => input.value).join("");
    if (hiddenToken) hiddenToken.value = code;

    otpInputs.forEach(input => {
      if (input.value) {
        input.classList.add("is-filled");
      } else {
        input.classList.remove("is-filled");
      }
    });

    return code;
  }

  function clearErrorStyles() {
    otpInputs.forEach(inp => inp.classList.remove("is-invalid"));
  }

  function markErrorStyles() {
    otpInputs.forEach(inp => inp.classList.add("is-invalid"));
  }

  function distributeDigits(digits, startIndex = 0) {
    const chars = digits.split("");
    let curIndex = startIndex;

    for (let i = 0; i < chars.length && curIndex < otpInputs.length; i++) {
      otpInputs[curIndex].value = chars[i];
      curIndex++;
    }

    const fullCode = syncCodeValue();

    if (curIndex < otpInputs.length) {
      otpInputs[curIndex].focus();
    } else {
      otpInputs[otpInputs.length - 1].focus();
      if (fullCode.length === 6) {
        handleVerify();
      }
    }
  }

  otpInputs.forEach((input, index) => {
    // Input Event: typing a digit
    input.addEventListener("input", (e) => {
      hideAlert();
      clearErrorStyles();

      const rawVal = e.target.value.replace(/\D/g, "");

      if (!rawVal) {
        e.target.value = "";
        syncCodeValue();
        return;
      }

      if (rawVal.length > 1) {
        distributeDigits(rawVal, index);
        return;
      }

      e.target.value = rawVal;
      const fullCode = syncCodeValue();

      if (index < otpInputs.length - 1) {
        otpInputs[index + 1].focus();
        otpInputs[index + 1].select();
      } else if (fullCode.length === 6) {
        if (submitBtn) submitBtn.focus();
        handleVerify();
      }
    });

    // Keydown Event: Backspace & navigation
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace") {
        if (!input.value && index > 0) {
          e.preventDefault();
          otpInputs[index - 1].value = "";
          otpInputs[index - 1].focus();
          syncCodeValue();
        } else {
          input.value = "";
          syncCodeValue();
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

    // Paste Event: handle pasting full 6 digits
    input.addEventListener("paste", (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData).getData("text");
      const digits = pasted.replace(/\D/g, "");
      if (digits) {
        distributeDigits(digits, index);
      }
    });

    input.addEventListener("focus", () => {
      input.select();
    });
  });

  // Focus on first box
  setTimeout(() => {
    if (otpInputs[0]) otpInputs[0].focus();
  }, 150);

  /* ── 4. Verify Code Submission ── */
  window.handleVerify = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    hideAlert();
    clearErrorStyles();

    const code = syncCodeValue();

    if (!code || code.length !== 6) {
      markErrorStyles();
      showAlert("Please enter the complete 6-digit verification code.", false);
      const firstEmpty = otpInputs.find(inp => !inp.value) || otpInputs[0];
      if (firstEmpty) firstEmpty.focus();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Verifying…";
    }

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: code }),
      });

      const data = await res.json();

      if (!res.ok) {
        showAlert(data.message || "Invalid or expired code. Please request a new one.", false);
        markErrorStyles();
        if (otpInputs[0]) {
          otpInputs[0].focus();
          otpInputs[0].select();
        }
        return;
      }

      showAlert(data.message || "Code verified! Redirecting to set your new password…", true);

      // Clean pending reset email
      sessionStorage.removeItem("pending_reset_email");
      sessionStorage.setItem("reset_verified_code", code);

      // Code is valid — proceed to reset password page
      setTimeout(() => {
        window.location.href = `reset-password.html?code=${encodeURIComponent(code)}`;
      }, 1000);
    } catch {
      showAlert("Network error. Please make sure the server is running.", false);
      markErrorStyles();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Verify Code";
      }
    }
  };
})();
