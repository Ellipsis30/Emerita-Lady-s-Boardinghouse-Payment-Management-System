const token = localStorage.getItem("landladyToken");
    if (!token) {
      window.location.href = "login.html";
    }

    const API_BASE = window.APP_CONFIG.API_BASE;
    const API_FLAGS = `${API_BASE}/api/admin/feature-flags`;
    const API_ENV = `${API_BASE}/api/admin/env-config`;
    const API_APPROVAL = `${API_BASE}/api/developer-approval`;

    const FLAG_LABELS = {};
    const flagStates = {};
    let envGroups = [];
    // Server-owned unlock state for external API changes.
    let approval = { unlocked: false, unlockedUntil: null, pending: false };

    const FLAG_DESCRIPTIONS = {
      reservation: "Controls room reservation and reservation status APIs.",
      qr_payment: "Controls dynamic QR code generation, polling, and demo payment confirmations.",
      cash_notice: "Controls cash payment intention and notice submissions.",
      digital_payment: "Controls digital payment screenshot / receipt proof uploads.",
      receipt_history: "Controls tenant receipt history queries and downloads.",
      tenant_notifications: "Controls tenant notifications feed and announcement fetching.",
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
        flagStates[f.key] = f.enabled;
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

      // Clamp long descriptions to keep the list short; offer More/Less.
      container.querySelectorAll(".switch-desc").forEach((desc) => {
        if (desc.scrollHeight <= desc.clientHeight + 1) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "desc-toggle";
        btn.textContent = "More";
        btn.addEventListener("click", () => {
          const expanded = desc.classList.toggle("expanded");
          btn.textContent = expanded ? "Less" : "More";
        });
        desc.after(btn);
      });
    }

    async function handleToggle(flagKey, newStatus) {
      const checkbox = document.getElementById(`toggle-${flagKey}`);
      const badge = document.getElementById(`badge-${flagKey}`);
      const label = FLAG_LABELS[flagKey] || flagKey;
      const isExternal = isExternalFlag(flagKey);

      // Turning an external API OFF needs the developer's approval first.
      if (!newStatus && isExternal && !approval.unlocked) {
        checkbox.checked = true;
        askForApproval(`Turning OFF ${label} needs developer approval.`);
        return;
      }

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
        if (!res.ok) {
          if (data.code === "DEVELOPER_APPROVAL_REQUIRED") {
            checkbox.checked = !newStatus;
            askForApproval(data.message);
            return;
          }
          throw new Error(data.message || "Failed to update feature setting.");
        }

        // Update badge UI
        if (badge) {
          badge.className = `status-badge ${newStatus ? "on" : "off"}`;
          badge.textContent = newStatus ? "Active (ON)" : "Disabled (OFF)";
        }

        flagStates[flagKey] = newStatus;
        refreshEnvLocks();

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

    // ── Environment configuration (external APIs only) ──────────────────────
    async function loadEnvConfig() {
      const container = document.getElementById("env-config-container");
      if (!container) return;

      try {
        const res = await fetch(API_ENV, {
          headers: { "Authorization": `Bearer ${token}` }
        });

        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to load environment configuration.");

        renderEnvConfig(data.groups || []);
      } catch (err) {
        console.error("Error loading environment configuration:", err);
        container.innerHTML = `<div class="loading-state" style="color:var(--red);">Failed to load environment configuration: ${escapeHtml(err.message)}</div>`;
      }
    }

    function renderEnvConfig(groups) {
      const container = document.getElementById("env-config-container");
      if (!groups.length) {
        container.innerHTML = '<div class="loading-state">No external API settings registered.</div>';
        return;
      }

      // Keep the row the user was editing open across re-renders.
      const openKey = container.querySelector("details[open]")?.id.replace("env-group-", "") || groups[0].key;
      envGroups = groups;

      container.innerHTML = groups.map((group) => {
        const statusClass = group.configured ? "on" : "off";
        const statusText = group.configured ? "Configured" : "Fallback";
        const lockReason = envLockReason(group);
        const locked = Boolean(lockReason);

        const fields = group.fields.map((field) => {
          const inputId = `env-${field.key}`;
          const current = field.secret ? "" : field.value;
          const placeholder = field.secret
            ? (field.preview || "Not set")
            : (field.placeholder || "Not set");

          const input = field.multiline
            ? `<textarea class="env-input" id="${inputId}" data-key="${field.key}" data-secret="${field.secret}" data-current="${escapeHtml(current)}" placeholder="${escapeHtml(placeholder)}" ${locked ? "disabled" : ""}></textarea>`
            : `<input class="env-input" type="${field.secret ? "password" : "text"}" id="${inputId}" data-key="${field.key}" data-secret="${field.secret}" data-current="${escapeHtml(current)}" value="${escapeHtml(current)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" ${locked ? "disabled" : ""} />`;

          const sourceText = field.source === "runtime"
            ? "Saved at runtime"
            : field.source === "env"
              ? "From .env"
              : "Not set";
          const previewText = field.secret && field.preview ? ` · ${escapeHtml(field.preview)}` : "";
          const clearButton = field.source === "runtime"
            ? `<button type="button" class="env-clear" onclick="clearEnvKey('${field.key}')" ${locked ? "disabled" : ""}>Clear saved value</button>`
            : "";
          const hint = field.hint ? `<div class="env-hint">${escapeHtml(field.hint)}</div>` : "";

          return `
            <div class="env-field">
              <label for="${inputId}">${escapeHtml(field.label)}</label>
              ${input}
              <div class="env-field-meta">
                <span class="env-source">${sourceText}${previewText}</span>
                ${clearButton}
              </div>
              ${hint}
            </div>
          `;
        }).join("");

        return `
          <details class="env-group" id="env-group-${group.key}" data-flag="${escapeHtml(group.flag)}" ${group.key === openKey ? "open" : ""}>
            <summary class="env-group-head">
              <div>
                <div class="env-group-title">${escapeHtml(group.label)}</div>
                <div class="env-group-fallback">${escapeHtml(group.fallback)}</div>
              </div>
              <span class="env-group-tail">
                <span class="status-badge ${statusClass}">${statusText}</span>
                <span class="env-chevron" aria-hidden="true"></span>
              </span>
            </summary>
            <div class="env-group-body">
              <div class="env-lock" ${locked ? "" : "hidden"}>${escapeHtml(lockReason)}</div>
              <div class="env-fields">${fields}</div>
              <div class="env-actions">
                <button type="button" class="env-btn primary" onclick="saveEnvGroup('${group.key}')" ${locked ? "disabled" : ""}>Save ${escapeHtml(group.label)}</button>
              </div>
            </div>
          </details>
        `;
      }).join("");

      // Only one API row open at a time.
      container.querySelectorAll("details.env-group").forEach((details) => {
        details.addEventListener("toggle", () => {
          if (!details.open) return;
          container.querySelectorAll("details.env-group").forEach((other) => {
            if (other !== details) other.open = false;
          });
        });
      });
    }

    function refreshEnvLocks() {
      document.querySelectorAll("details.env-group").forEach((details) => {
        const flag = details.dataset.flag;
        const reason = envLockReason({ flag, label: FLAG_LABELS[flag] || flag });
        const locked = Boolean(reason);
        details.querySelectorAll(".env-input, .env-clear, .env-btn").forEach((control) => {
          control.disabled = locked;
        });
        const note = details.querySelector(".env-lock");
        if (note) {
          note.textContent = reason;
          note.hidden = !locked;
        }
      });
    }

    function envLockReason(group) {
      if (!approval.unlocked) {
        return "🔒 External APIs are locked. Get developer approval in the Feature Flags tab before editing credentials.";
      }
      if (flagStates[group.flag] === true) {
        return `🔒 Turn OFF the ${FLAG_LABELS[group.flag] || group.label} switch in Feature Flags before editing these credentials.`;
      }
      return "";
    }

    async function saveEnvGroup(groupKey) {
      const group = document.getElementById(`env-group-${groupKey}`);
      if (!group) return;

      const meta = envGroups.find((item) => item.key === groupKey);
      if (!approval.unlocked) {
        askForApproval("Editing external API credentials needs developer approval.");
        return;
      }
      if (meta && flagStates[meta.flag] === true) {
        showAlert(`Turn OFF the ${escapeHtml(FLAG_LABELS[meta.flag] || meta.label)} switch in Feature Flags before editing its credentials.`, false);
        return;
      }

      const updates = {};
      group.querySelectorAll("[data-key]").forEach((input) => {
        const key = input.dataset.key;
        const value = input.value.trim();
        const isSecret = input.dataset.secret === "true";

        if (isSecret) {
          if (value) updates[key] = value;
        } else if (value && value !== input.dataset.current) {
          updates[key] = value;
        }
      });

      if (!Object.keys(updates).length) {
        showAlert("No changes to save in this group.", false);
        return;
      }

      await saveEnvConfig({ updates });
    }

    async function clearEnvKey(key) {
      const meta = envGroups.find((item) => item.fields.some((field) => field.key === key));
      if (!approval.unlocked) {
        askForApproval("Editing external API credentials needs developer approval.");
        return;
      }
      if (meta && flagStates[meta.flag] === true) {
        showAlert(`Turn OFF the ${escapeHtml(FLAG_LABELS[meta.flag] || meta.label)} switch in Feature Flags before editing its credentials.`, false);
        return;
      }

      const confirmed = window.confirm(`Clear the saved runtime value for ${key}?\n\nThe .env value (if any) becomes active again.`);
      if (!confirmed) return;
      await saveEnvConfig({ clear: [key] });
    }

    async function saveEnvConfig(body) {
      const controls = document.querySelectorAll(".env-btn, .env-clear");
      controls.forEach((control) => { control.disabled = true; });

      try {
        const res = await fetch(API_ENV, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify(body)
        });

        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem("landladyToken");
          window.location.href = "login.html";
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          if (data.code === "DEVELOPER_APPROVAL_REQUIRED") {
            askForApproval(data.message);
            return;
          }
          throw new Error(data.message || "Failed to save environment configuration.");
        }

        renderEnvConfig(data.groups || []);
        showAlert(data.message || "Configuration saved and applied.", true);
      } catch (err) {
        console.error("Environment configuration save error:", err);
        showAlert(`Failed to save: ${escapeHtml(err.message)}`, false);
      } finally {
        controls.forEach((control) => { control.disabled = false; });
        refreshEnvLocks();
      }
    }

    // ── Developer approval for external API changes ─────────────────────────
    function isExternalFlag(flagKey) {
      return (FLAG_DESCRIPTIONS[flagKey] || "").startsWith("EXTERNAL API");
    }

    function askForApproval(reason) {
      if (approval.pending) {
        showAlert("Waiting for the developer to approve. This page updates automatically.", false);
        return;
      }
      if (!window.confirm(`${reason}\n\nRequest developer approval now?`)) return;
      requestApproval();
    }

    async function requestApproval() {
      try {
        const res = await fetch(`${API_APPROVAL}/request`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Could not request approval.");
        approval = data;
        renderApprovalBanner();
        showAlert(escapeHtml(
          data.emailSimulated
            ? "Email is in mock mode, so nothing was sent. Open the approve link printed in the server terminal."
            : (data.message || "Approval request sent to the developer.")
        ), true);
      } catch (err) {
        showAlert(`Approval request failed: ${escapeHtml(err.message)}`, false);
      }
    }

    async function lockExternalApis() {
      try {
        const res = await fetch(`${API_APPROVAL}/lock`, {
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Could not lock external APIs.");
        approval = data;
        renderApprovalBanner();
        refreshEnvLocks();
        showAlert("External APIs locked.", true);
      } catch (err) {
        showAlert(`Failed to lock: ${escapeHtml(err.message)}`, false);
      }
    }

    async function refreshApproval() {
      try {
        const res = await fetch(`${API_APPROVAL}/status`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        if (!res.ok) return;
        const data = await res.json();
        const wasUnlocked = approval.unlocked;
        approval = data;
        renderApprovalBanner();
        refreshEnvLocks();
        if (!wasUnlocked && data.unlocked) {
          showAlert("Developer approved. External APIs are unlocked.", true);
        }
      } catch (err) {
        console.error("Approval status error:", err);
      }
    }

    function renderApprovalBanner() {
      const box = document.getElementById("approval-banner");
      if (!box) return;

      if (approval.unlocked) {
        const time = approval.unlockedUntil
          ? new Date(approval.unlockedUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
          : "";
        box.className = "approval-banner unlocked";
        box.innerHTML = `<span>🔓 External APIs unlocked${time ? ` until ${escapeHtml(time)}` : ""}. You can turn them OFF or edit their credentials.</span><button type="button" class="env-btn" id="btn-lock-external">Lock now</button>`;
        document.getElementById("btn-lock-external").onclick = lockExternalApis;
      } else if (approval.pending) {
        box.className = "approval-banner pending";
        box.innerHTML = `<span>⏳ Waiting for the developer to approve external API changes. This page updates automatically.</span>`;
      } else {
        box.className = "approval-banner locked";
        box.innerHTML = `<span>🔒 External APIs are locked. Turning one OFF or editing its credentials needs developer approval.</span><button type="button" class="env-btn" id="btn-request-approval">Request approval</button>`;
        document.getElementById("btn-request-approval").onclick = requestApproval;
      }
      box.hidden = false;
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

    // Tabs keep each settings section one screen tall instead of one long page.
    (function initTabs() {
      const tabs = document.querySelectorAll(".tab-btn");
      tabs.forEach((btn) => {
        btn.addEventListener("click", () => {
          tabs.forEach((other) => {
            const active = other === btn;
            other.classList.toggle("active", active);
            other.setAttribute("aria-selected", String(active));
            document.getElementById(other.dataset.tab).hidden = !active;
          });
        });
      });
    })();

    refreshApproval().then(loadFlags).then(loadEnvConfig);
    // Poll so the page unlocks itself the moment the developer approves.
    setInterval(refreshApproval, 10000);
