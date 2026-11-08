// Member 3's Password Reset endpoint
    const API_URL = `${window.APP_CONFIG.API_BASE}/api/tenant/auth/forgot-password`;

    function showAlert(msg, isSuccess = true) {
      const box = document.getElementById("alert-box");
      box.className = `alert ${isSuccess ? 'success' : 'error'}`;
      box.textContent = msg;
    }

    async function handleForgot(e) {
      e.preventDefault();
      const btn = document.getElementById("btn-submit");
      const identifier = document.getElementById("identifier").value.trim();

      btn.disabled = true;
      btn.textContent = "Sending reset token...";

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: identifier }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to process request");

        sessionStorage.setItem("pending_reset_email", identifier);
        showAlert(data.message || "Verification code has been sent to your email.", true);
        setTimeout(() => {
          window.location.href = `verify-reset-code.html?email=${encodeURIComponent(identifier)}`;
        }, 1500);
      } catch (err) {
        showAlert(err.message + " (Note: Please double check if the node index.js is running and the mongoDB is connected)", false);
      } finally {
        btn.disabled = false;
        btn.textContent = "Send Reset Token";
      }
    }
