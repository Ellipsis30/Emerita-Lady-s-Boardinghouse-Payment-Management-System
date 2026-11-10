const token = localStorage.getItem("landladyToken");
    if (!token) {
      window.location.href = "login.html";
    }

    const API_BASE = window.APP_CONFIG.API_BASE;
    const API_FLAGS = `${API_BASE}/api/admin/feature-flags`;

    const FLAG_LABELS = {};

    const FLAG_DESCRIPTIONS = {
      reservation: "Controls T-015 room reservation and reservation status APIs.",
      qr_payment: "Controls T-016 dynamic QR code generation, polling, and demo payment confirmations.",
      cash_notice: "Controls T-017 cash payment intention and notice submissions.",
      digital_payment: "Controls T-018 digital payment screenshot / receipt proof uploads.",
      receipt_history: "Controls T-020 and T-021 tenant receipt history queries and downloads.",
      tenant_notifications: "Controls T-011 tenant notifications feed and announcement fetching.",
      recaptcha: "EXTERNAL API: Google reCAPTCHA verification on tenant and landlady logins. When OFF, the widget is hidden, no Google verification call is made, and password login continues without CAPTCHA.",
      email_service: "EXTERNAL API: Gmail SMTP / Nodemailer email delivery for reminders and reset links. When OFF, halts external network calls and safely simulates deliveries.",
      google_calendar: "EXTERNAL API: Google Calendar integration, web sync, and embedded calendar in the Landlady Dashboard. When OFF, sync actions, links, and the embedded calendar are unavailable.",
      cloudinary: "EXTERNAL API: Cloudinary Cloud Storage. When OFF, switches receipt uploads to local server disk storage (uploads/receipts/) without interrupting payment proofs.",
      ocr_space: "EXTERNAL API: OCR.space Data Extraction. When OFF, skips auto-reading receipt screenshots and prompts tenants to manually type their reference number.",
      google_auth: "EXTERNAL API: Google Sign-In (OAuth 2.0). When OFF, disables Google Sign-In on the tenant portal and returns a 503 Service Unavailable notice.",
      stripe: "EXTERNAL API: Stripe Card Payment Gateway. When OFF, disables credit/debit card checkout sessions and returns a 503 Service Unavailable notice.",
      openstreetmap: "EXTERNAL API: OpenStreetMap tile layer for the boardinghouse location map. When OFF, the landing page loads no Leaflet files or map tiles and shows a map-unavailable notice."
    };

    function showAlert(msg, isSuccess = false) {
      const box = document.getElementById("alert-box");
      box.className = `alert ${isSuccess ? "alert-success" : "alert-error"}`;
      box.hidden = false;
      box.innerHTML = `<span>${msg}</span><button onclick="this.parentElement.hidden=true" style="background:none;border:none;cursor:pointer;font-weight:bold;margin-left:12px;">✕</button>`;
      if (isSuccess) {
        setTimeout(() => { box.hidden = true; }, 3500);
      }
    }

    async function loadFlags() {
      const container = document.getElementById("switches-container");
      try {
        const res = await fetch(API_FLAGS, {
          headers: { "Authorization": `Bearer ${token}` }
        });

        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to load feature flags.");

        renderFlags(data.flags || []);
      } catch (err) {
        console.error("Error loading flags:", err);
        container.innerHTML = `<div class="loading-state" style="color:var(--red);">Failed to load technical settings: ${escapeHtml(err.message)}</div>`;
      }
    }

    function renderFlags(flags) {
      const container = document.getElementById("switches-container");
      if (!flags.length) {
        container.innerHTML = '<div class="loading-state">No feature flags registered.</div>';
        return;
      }

      container.innerHTML = flags.map(f => {
        FLAG_LABELS[f.key] = f.label;
        const desc = FLAG_DESCRIPTIONS[f.key] || "Manages this API endpoint availability.";
        const statusClass = f.enabled ? "on" : "off";
        const statusText = f.enabled ? "Active (ON)" : "Disabled (OFF)";

        return `
          <div class="switch-row" id="row-${escapeHtml(f.key)}">
            <div class="switch-info">
              <div class="switch-title">
                ${escapeHtml(f.label)}
                <span class="switch-code">${escapeHtml(f.key)}</span>
                <span class="status-badge ${statusClass}" id="badge-${escapeHtml(f.key)}">${statusText}</span>
              </div>
              <div class="switch-desc">${escapeHtml(desc)}</div>
            </div>
            <label class="toggle-container" title="Click to toggle ${escapeHtml(f.label)}">
              <input type="checkbox" id="toggle-${escapeHtml(f.key)}" ${f.enabled ? "checked" : ""} onchange="handleToggle('${escapeHtml(f.key)}', this.checked)">
              <span class="slider"></span>
            </label>
          </div>
        `;
      }).join("");
    }

    async function handleToggle(flagKey, newStatus) {
      const checkbox = document.getElementById(`toggle-${flagKey}`);
      const badge = document.getElementById(`badge-${flagKey}`);
      const label = FLAG_LABELS[flagKey] || flagKey;
      const isExternal = (FLAG_DESCRIPTIONS[flagKey] || "").startsWith("EXTERNAL API");

      // Turning something OFF is the risky direction: make the effect explicit.
      if (!newStatus) {
        const effect = isExternal
          ? "All calls to this external API stop immediately. The system will use its local fallback or disable the dependent action until you turn it back ON."
          : "Dependent API endpoints will return a disabled response until you turn it back ON.";
        if (!window.confirm(`Turn OFF ${label}?\n\n${effect}`)) {
          checkbox.checked = true;
          return;
        }
      }

      checkbox.disabled = true;

      try {
        const res = await fetch(API_FLAGS, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ flag: flagKey, enabled: newStatus })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to update feature setting.");

        // Update badge UI
        if (badge) {
          badge.className = `status-badge ${newStatus ? "on" : "off"}`;
          badge.textContent = newStatus ? "Active (ON)" : "Disabled (OFF)";
        }

        showAlert(`<strong>${escapeHtml(label)}</strong> is now ${newStatus ? "ON" : "OFF"}. ${isExternal && !newStatus ? "External calls have stopped." : "Changes apply immediately."}`, true);
      } catch (err) {
        console.error("Toggle error:", err);
        showAlert(`Failed to toggle: ${err.message}`, false);
        // Revert UI switch
        checkbox.checked = !newStatus;
      } finally {
        checkbox.disabled = false;
      }
    }

    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
    }

    async function handleLogout() {
      const confirmed = window.confirm("Are you sure you want to log out?");
      if (!confirmed) return;

      const btn = document.getElementById("btn-logout");
      btn.disabled = true;
      btn.textContent = "Logging out...";

      try {
        await fetch(window.APP_CONFIG.API_BASE + "/api/landlady/logout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          }
        });
      } catch (err) {
        console.error("Logout error:", err);
      } finally {
        localStorage.removeItem("landladyToken");
        window.location.href = "login.html";
      }
    }

    // btn-logout is injected by loader.js — defer binding
(function bindLogout() {
  const btn = document.getElementById('btn-logout');
  if (btn && !btn.dataset.bound) {
    btn.dataset.bound = 'true';
    btn.addEventListener('click', handleLogout);
  } else if (!btn) {
    setTimeout(bindLogout, 200);
  }
})();

    loadFlags();
