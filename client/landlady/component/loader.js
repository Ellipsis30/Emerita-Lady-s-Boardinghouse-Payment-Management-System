/**
 * Landlady Portal - Component Loader
 * Emerita Boardinghouse Payment Management System
 * Non-destructive component enhancement:
 * - If components already exist in HTML (pre-rendered), enhances them with 0 DOM mutations / 0 flicker.
 * - If placeholder mount points exist, injects templates instantly.
 */

(function () {
  const TEMPLATES = {
    sidebar: `<!-- Sidebar Component -->
<aside class="app-sidebar" id="landlady-app-sidebar" aria-label="Admin Sidebar Navigation">
  <a href="dashboard.html" class="sidebar-brand" title="Emerita Admin Portal">
    <div class="sidebar-brand-logo"><span>(LOGO)</span></div>
    <div class="sidebar-brand-info">
      <div class="sidebar-brand-name">EMERITA LADIES' BOARDING HOUSE</div>
      <div class="sidebar-brand-badge">ADMIN PANEL</div>
    </div>
  </a>

  <div class="sidebar-nav-scroll">
    <div class="sidebar-group">
      <div class="sidebar-group-title">MAIN</div>
      <nav class="sidebar-menu">
        <a class="sidebar-link" href="dashboard.html" data-page="dashboard" title="Dashboard">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1v-9.5z" />
          </svg>
          <span class="sidebar-link-text">Dashboard</span>
        </a>
        <a class="sidebar-link" href="tenants.html" data-page="tenants" title="Tenants">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span class="sidebar-link-text">Tenants</span>
        </a>
      </nav>
    </div>

    <div class="sidebar-group">
      <div class="sidebar-group-title">PAYMENTS AND RECIEPTS</div>
      <nav class="sidebar-menu">
        <a class="sidebar-link" href="transactions.html" data-page="transactions" title="Transactions">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
          <span class="sidebar-link-text">Transactions</span>
        </a>
        <a class="sidebar-link" href="dashboard.html#manual-payment" data-page="manual-payment" title="Record Payment">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="6" width="20" height="12" rx="2" />
            <circle cx="12" cy="12" r="2.5" />
            <line x1="6" y1="12" x2="6.01" y2="12" />
            <line x1="18" y1="12" x2="18.01" y2="12" />
          </svg>
          <span class="sidebar-link-text">Record Payment</span>
        </a>
        <a class="sidebar-link" href="bill-review.html" data-page="bill-review" title="Tenant Bills">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <span class="sidebar-link-text">Tenant Bills</span>
        </a>
        </nav>
    </div>

    <div class="sidebar-group">
      <div class="sidebar-group-title">REPORTS &amp; LOGS</div>
      <nav class="sidebar-menu">
        <a class="sidebar-link" href="reports.html" data-page="reports" title="Reports">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
          <span class="sidebar-link-text">REPORTS</span>
        </a>
        <a class="sidebar-link" href="audit-log.html" data-page="audit-log" title="Audit Log">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="8" y1="6" x2="21" y2="6" />
            <line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" />
            <line x1="3" y1="6" x2="3.01" y2="6" />
            <line x1="3" y1="12" x2="3.01" y2="12" />
            <line x1="3" y1="18" x2="3.01" y2="18" />
          </svg>
          <span class="sidebar-link-text">Audit Log</span>
        </a>
      </nav>
    </div>

    <div class="sidebar-group">
      <div class="sidebar-group-title">SYSTEM SETTINGS &amp; PROFILE</div>
      <nav class="sidebar-menu">
        <a class="sidebar-link" href="technical-settings.html" data-page="technical-settings" title="Technical Settings">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span class="sidebar-link-text">Technical Settings</span>
        </a>
        </nav>
    </div>
  </div>

  <div class="sidebar-bottom">
    <button type="button" class="sidebar-link sidebar-logout" id="btn-logout" title="Log out of Admin Portal">
      <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
      <span class="sidebar-link-text">Log Out</span>
    </button>
  </div>
</aside>`,

    header: `<!-- Header Component -->
<header class="top-header" id="landlady-top-header" aria-label="Admin Top Bar">
  <div class="top-header-left">
    <button type="button" class="sidebar-toggle-btn" id="btn-sidebar-toggle" aria-label="Toggle navigation menu" title="Toggle Menu">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <line x1="3" y1="18" x2="21" y2="18" />
      </svg>
    </button>
  </div>

  <div class="top-header-right">
    <button type="button" class="header-icon-btn" id="btn-notif-bell" aria-label="Notifications" title="Notifications">
      <svg class="header-bell-icon" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z"/>
      </svg>
      <span class="notif-badge" id="header-notif-badge" hidden>0</span>
    </button>

    <a href="billing-settings.html" class="header-profile-chip" title="View Account Profile">
      <div class="header-avatar-circle">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
        </svg>
      </div>
      <span class="header-user-name" id="landlady-display-name">(E.G MALOLOT, CEREN HOPE)</span>
    </a>
  </div>
</header>`,

    footer: `<!-- Footer Component -->
<footer class="app-footer">
  <div class="footer-title">FOOTER</div>
  <div class="footer-sub">Emerita Lady's Boardinghouse Payment Management System &bull; Admin Portal &copy; 2026</div>
</footer>`
  };

  function injectComponentImmediate(name, targetSelector) {
    const target = document.querySelector(targetSelector);
    if (!target) return;
    if (TEMPLATES[name]) {
      target.outerHTML = TEMPLATES[name];
    }
  }

  function highlightActiveSidebarLink() {
    const currentPath = window.location.pathname.split("/").pop() || "dashboard.html";
    const currentHash = window.location.hash;
    const links = document.querySelectorAll(".app-sidebar .sidebar-link, .app-sidebar .dash-tab");

    links.forEach((link) => {
      const href = link.getAttribute("href");
      if (!href) return;

      const [linkPath, linkHash] = href.split("#");

      if (linkHash && currentHash && linkHash === currentHash.replace("#", "")) {
        link.classList.add("active");
      } else if (!currentHash && (linkPath === currentPath || (!linkPath && currentPath === "dashboard.html"))) {
        link.classList.add("active");
      } else if (!linkHash && linkPath && linkPath === currentPath) {
        link.classList.add("active");
      } else {
        link.classList.remove("active");
      }
    });
  }

  function attachSmoothSidebarNavigation() {
    const isDashboard = window.location.pathname.endsWith("dashboard.html") || window.location.pathname.endsWith("/landlady/") || window.location.pathname.endsWith("/landlady");
    if (!isDashboard) return;

    const links = document.querySelectorAll(".app-sidebar .sidebar-link");
    links.forEach((link) => {
      const href = link.getAttribute("href");
      if (!href) return;

      if (href === "dashboard.html" || href === "dashboard.html#calendar") {
        link.addEventListener("click", (e) => {
          e.preventDefault();
          if (typeof window.switchDashboardTab === "function") {
            window.switchDashboardTab("calendar");
          }
          history.pushState(null, null, "dashboard.html");
          highlightActiveSidebarLink();
        });
      } else if (href === "dashboard.html#manual-payment") {
        link.addEventListener("click", (e) => {
          e.preventDefault();
          if (typeof window.switchDashboardTab === "function") {
            window.switchDashboardTab("manual-payment");
          }
          history.pushState(null, null, "#manual-payment");
          highlightActiveSidebarLink();
        });
      }
    });
  }

  function attachLogoutHandler() {
    const logoutBtns = document.querySelectorAll("#btn-logout, .sidebar-logout, .btn-logout");
    logoutBtns.forEach((btn) => {
      if (btn && !btn.dataset.bound) {
        btn.dataset.bound = "true";
        btn.addEventListener("click", () => {
          localStorage.removeItem("landladyToken");
          localStorage.removeItem("landladyEmail");
          localStorage.removeItem("landladyName");
          window.location.href = "login.html";
        });
      }
    });
  }

  function attachMobileSidebarToggle() {
    const toggleBtn = document.getElementById("btn-sidebar-toggle");
    const sidebar = document.getElementById("landlady-app-sidebar");
    if (toggleBtn && sidebar && !toggleBtn.dataset.bound) {
      toggleBtn.dataset.bound = "true";
      toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        sidebar.classList.toggle("sidebar-open");
      });

      document.addEventListener("click", (e) => {
        if (!sidebar.contains(e.target) && !toggleBtn.contains(e.target)) {
          sidebar.classList.remove("sidebar-open");
        }
      });
    }
  }

  function updateLandladyDisplayName() {
    const nameEl = document.getElementById("landlady-display-name");
    if (!nameEl) return;
    const storedName = localStorage.getItem("landladyName");
    const storedEmail = localStorage.getItem("landladyEmail");
    if (storedName && storedName.trim()) {
      nameEl.textContent = storedName.toUpperCase();
    } else if (storedEmail && storedEmail.trim()) {
      nameEl.textContent = storedEmail.toUpperCase();
    } else {
      nameEl.textContent = "(E.G MALOLOT, CEREN HOPE)";
    }
  }

  // Sidebar page → permission area. Pages without an area stay visible.
  const PAGE_AREAS = {
    tenants: "tenants",
    rooms: "tenants",
    transactions: "payments",
    "manual-payment": "payments",
    "bill-review": "billing",
    reports: "reports",
    "audit-log": "audit",
    "technical-settings": "system",
  };

  function addUsersLink() {
    const sidebar = document.getElementById("landlady-app-sidebar");
    if (!sidebar || sidebar.querySelector('[data-page="users"]')) return;
    const settingsLink = sidebar.querySelector('[data-page="technical-settings"]');
    if (!settingsLink) return;

    const link = document.createElement("a");
    link.className = "sidebar-link";
    link.href = "users.html";
    link.dataset.page = "users";
    link.title = "User Management";
    link.innerHTML =
      '<svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>' +
      '<circle cx="9" cy="7" r="4"/>' +
      '<path d="M22 21v-2a4 4 0 0 0-3-3.87"/>' +
      '<path d="M16 3.13a4 4 0 0 1 0 7.75"/>' +
      "</svg>" +
      '<span class="sidebar-link-text">User Management</span>';
    settingsLink.parentNode.insertBefore(link, settingsLink.nextSibling);
  }

  function addRoomsLink() {
    const sidebar = document.getElementById("landlady-app-sidebar");
    if (!sidebar || sidebar.querySelector('[data-page="rooms"]')) return;
    const tenantsLink = sidebar.querySelector('[data-page="tenants"]');
    if (!tenantsLink) return;

    const link = document.createElement("a");
    link.className = "sidebar-link";
    link.href = "rooms.html";
    link.dataset.page = "rooms";
    link.title = "Rooms";
    link.innerHTML =
      '<svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17"/>' +
      '<path d="M15 9h4a1 1 0 0 1 1 1v11"/>' +
      '<path d="M2 21h20"/>' +
      '<circle cx="11" cy="12" r="1"/>' +
      "</svg>" +
      '<span class="sidebar-link-text">Rooms</span>';
    tenantsLink.parentNode.insertBefore(link, tenantsLink.nextSibling);
  }

  function applyAdminPermissions(admin) {
    const permissions = admin.permissions || [];
    const isOwner = admin.role === "owner";

    if (admin.fullName) localStorage.setItem("landladyName", admin.fullName);
    if (admin.email) localStorage.setItem("landladyEmail", admin.email);
    updateLandladyDisplayName();

    document.querySelectorAll(".app-sidebar .sidebar-link[data-page]").forEach((link) => {
      const area = PAGE_AREAS[link.dataset.page];
      if (area && !permissions.includes(area)) link.style.display = "none";
    });

    if (permissions.includes("tenants")) addRoomsLink();

    if (isOwner) {
      addUsersLink();
      highlightActiveSidebarLink();
    }

    // Hide group headings whose links are all denied.
    document.querySelectorAll(".app-sidebar .sidebar-group").forEach((group) => {
      const visible = [...group.querySelectorAll(".sidebar-link")].some(
        (link) => link.style.display !== "none"
      );
      group.style.display = visible ? "" : "none";
    });

    // UI hiding is not security — the server also returns 403.
    const currentPage = window.location.pathname.split("/").pop();
    if (currentPage === "users.html" && !isOwner) {
      window.location.replace("dashboard.html");
    }
    if (currentPage === "rooms.html" && !isOwner && !permissions.includes("tenants")) {
      window.location.replace("dashboard.html");
    }
  }

  async function loadAdminPermissions() {
    const token = localStorage.getItem("landladyToken");
    if (!token) return;
    try {
      const res = await fetch(`${window.APP_CONFIG.API_BASE}/api/landlady/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        // Deactivated or demoted: end the admin session immediately.
        localStorage.removeItem("landladyToken");
        window.location.replace("login.html");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.admin) applyAdminPermissions(data.admin);
    } catch (err) {
      // Network failure: leave the sidebar as-is; page scripts report errors.
    }
  }

  function init() {
    // 1. Only inject if elements are NOT already in the DOM (prevents DOM destruction/flicker)
    if (!document.getElementById("landlady-app-sidebar")) {
      injectComponentImmediate("sidebar", '[data-component="sidebar"], #sidebar-mount');
    }
    if (!document.getElementById("landlady-top-header")) {
      injectComponentImmediate("header", '[data-component="header"], #header-mount');
    }
    if (!document.querySelector(".app-footer")) {
      injectComponentImmediate("footer", '[data-component="footer"], #footer-mount');
    }

    // 2. Set active route styling immediately
    highlightActiveSidebarLink();

    // 3. Attach handlers
    attachSmoothSidebarNavigation();
    attachLogoutHandler();
    attachMobileSidebarToggle();
    updateLandladyDisplayName();
    loadAdminPermissions();

    // 4. Listen for popstate and hash changes
    window.addEventListener("hashchange", () => {
      highlightActiveSidebarLink();
      const hash = window.location.hash.replace("#", "");
      if (hash && typeof window.switchDashboardTab === "function") {
        window.switchDashboardTab(hash);
      }
    });
    window.addEventListener("popstate", highlightActiveSidebarLink);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
