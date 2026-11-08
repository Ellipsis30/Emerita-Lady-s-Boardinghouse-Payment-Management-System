const API_URL = `${window.APP_CONFIG.API_BASE}/api/landlady/reset-password`;
    const form = document.getElementById("reset-form");
    const alertBox = document.getElementById("alert-box");
    const resetCode = new URLSearchParams(window.location.search).get("code");

    if (window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }

    function showAlert(message, isSuccess = false) {
      alertBox.className = `alert ${isSuccess ? "success" : "error"}`;
      alertBox.textContent = message;
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = document.getElementById("new-password").value;
      const confirmation = document.getElementById("confirm-password").value;
      const button = document.getElementById("btn-submit");

      if (!resetCode || !/^\d{6}$/.test(resetCode)) {
        showAlert("No valid reset code was found. Request a new code to continue.");
        return;
      }
      if (password !== confirmation) {
        showAlert("Passwords do not match. Please try again.");
        document.getElementById("confirm-password").focus();
        return;
      }
      if (new TextEncoder().encode(password).length > 72) {
        showAlert("Password must be no more than 72 bytes.");
        return;
      }

      button.disabled = true;
      button.textContent = "Updating password...";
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

        showAlert(data.message || "Password updated successfully. Redirecting to login...", true);
        form.hidden = true;
        setTimeout(() => {
          window.location.href = "login.html";
        }, 1500);
      } catch (error) {
        showAlert(error.message || "Network error. Please make sure the server is running.");
      } finally {
        button.disabled = false;
        button.textContent = "Update Password";
      }
    });
