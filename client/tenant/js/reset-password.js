(function () {
  const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE)
    ? window.APP_CONFIG.API_BASE
    : `${window.location.protocol === "https:" ? "https:" : "http:"}//${window.location.hostname || "localhost"}:5000`;

  const API_URL = `${API_BASE}/api/tenant/auth/reset-password`;

  const alertBox = document.getElementById("alert-box");
  const submitBtn = document.getElementById("btn-submit");
  const urlParams = new URLSearchParams(window.location.search);
  const codeParam = urlParams.get("code") || sessionStorage.getItem("reset_verified_code") || "";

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

  // Toggle show/hide password
  window.togglePasswordVisibility = function (fieldId, btn) {
    const input = document.getElementById(fieldId);
    if (!input) return;

    if (input.type === "password") {
      input.type = "text";
      btn.style.color = "#754aba";
      btn.setAttribute("aria-label", "Hide password");
    } else {
      input.type = "password";
      btn.style.color = "#94a3b8";
      btn.setAttribute("aria-label", "Show password");
    }
  };

  // If code is missing from URL and storage, warn user immediately
  if (!codeParam) {
    showAlert("No verification code found. Please verify your code first or request a new one.", false);
    if (submitBtn) submitBtn.disabled = true;
  }

  window.handleReset = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    hideAlert();

    const token = codeParam.trim();
    const newPassword = document.getElementById("new-password").value;
    const confirmPassword = document.getElementById("confirm-password").value;

    if (!token) {
      showAlert("Verification code is missing. Please go back to verify your code.", false);
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      showAlert("Password must be at least 6 characters long.", false);
      document.getElementById("new-password").focus();
      return;
    }

    if (newPassword !== confirmPassword) {
      showAlert("Passwords do not match. Please re-enter both passwords.", false);
      document.getElementById("confirm-password").focus();
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Updating password…";
    }

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Password reset failed.");

      showAlert(data.message || "Password successfully updated! Redirecting to login…", true);

      // Clean up storage
      sessionStorage.removeItem("reset_verified_code");
      sessionStorage.removeItem("pending_reset_email");

      setTimeout(() => {
        window.location.href = "login.html";
      }, 1500);
    } catch (err) {
      showAlert(err.message || "Failed to reset password. Please try again.", false);
    } finally {
      if (submitBtn && codeParam) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Update Password";
      }
    }
  };
})();
