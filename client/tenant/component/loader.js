/**
 * Tenant Portal - Component Loader
 * Emerita Boardinghouse Payment Management System
 * Automatically mounts/enhances sidebar, header, and footer across all tenant pages.
 */

(function () {
  const TEMPLATES = {
    sidebar: `<!-- Sidebar Component -->
<aside class="tenant-sidebar" id="tenant-sidebar" aria-label="Tenant Sidebar Navigation">
  <a href="tenant-dashboard.html" class="sidebar-brand" title="Emerita Tenant Portal">
    <div class="sidebar-brand-logo">E</div>
    <div class="sidebar-brand-info">
      <div class="sidebar-brand-name">Emerita Ladies'<br>Boarding House</div>
      <div class="sidebar-brand-badge">TENANT PORTAL</div>
    </div>
  </a>

  <div class="sidebar-nav-scroll">
    <div class="sidebar-group">
      <div class="sidebar-group-title">NAVIGATION</div>
      <nav class="sidebar-menu">
        <a class="sidebar-link" href="tenant-dashboard.html" data-page="dashboard" title="Dashboard">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
            <rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
          </svg>
          <span class="sidebar-link-text">Dashboard</span>
        </a>

        <a class="sidebar-link" href="billing-statement.html" data-page="statement" title="Billing Statement">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
          </svg>
          <span class="sidebar-link-text">Billing Statement</span>
        </a>

        <a class="sidebar-link" href="pay-now.html" data-page="pay-now" title="Pay Now">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="6" width="20" height="12" rx="2"/>
            <circle cx="12" cy="12" r="2.5"/>
            <line x1="6" y1="12" x2="6.01" y2="12"/><line x1="18" y1="12" x2="18.01" y2="12"/>
          </svg>
          <span class="sidebar-link-text">Pay Now</span>
        </a>

        <a class="sidebar-link" href="receipts.html" data-page="receipts" title="Receipt History">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2z"/>
          </svg>
          <span class="sidebar-link-text">Receipt History</span>
        </a>

        <a class="sidebar-link" href="unit-lease.html" data-page="lease" title="Unit &amp; Lease">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1v-9.5z"/>
          </svg>
          <span class="sidebar-link-text">Unit &amp; Lease</span>
        </a>

        <a class="sidebar-link" href="reservation.html" data-page="reservation" title="Room Reservation">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <span class="sidebar-link-text">Room Reservation</span>
        </a>

        <a class="sidebar-link" href="notifications.html" data-page="notifications" title="Notifications">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
          </svg>
          <span class="sidebar-link-text">Notifications</span>
        </a>
      </nav>
    </div>

    <div class="sidebar-group">
      <div class="sidebar-group-title">ACCOUNT</div>
      <nav class="sidebar-menu">
        <a class="sidebar-link" href="profile.html" data-page="profile" title="Tenant Profile">
          <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
          </svg>
          <span class="sidebar-link-text">Tenant Profile</span>
        </a>
      </nav>
    </div>
  </div>

  <div class="sidebar-bottom">
    <button type="button" class="sidebar-link sidebar-logout" id="btn-logout" title="Log out of Tenant Portal">
      <svg class="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
        <polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
      </svg>
      <span class="sidebar-link-text">Log Out</span>
    </button>
  </div>
</aside>`,

    header: `<!-- Header Component -->
<header class="tenant-top-header" id="tenant-top-header" aria-label="Tenant Top Bar">
  <div class="tenant-header-left">
    <button type="button" class="sidebar-toggle-btn" id="btn-sidebar-toggle" aria-label="Toggle navigation menu" title="Toggle Menu">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
      </svg>
    </button>
    <span class="header-page-title" id="header-page-title">Tenant Portal</span>
  </div>

  <div class="tenant-header-right">
    <a href="notifications.html" class="header-icon-btn" id="btn-notif-bell" aria-label="Notifications" title="Notifications & Due Date Alerts">
      <svg class="header-bell-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
      </svg>
      <span class="notif-badge" id="bell-badge" style="display:none;">1</span>
    </a>

    <a href="profile.html" class="header-profile-chip" title="View Profile">
      <div class="header-avatar-circle" id="avatar-initials">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="8" r="4"/><path d="M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/>
        </svg>
      </div>
      <span class="header-user-name" id="tenant-display-name">Loading…</span>
    </a>
  </div>
</header>`,

    footer: `<!-- Footer Component -->
<footer class="tenant-footer" id="tenant-footer">
  <span>© 2026 <span class="footer-brand">Emerita Lady's Boardinghouse</span> Payment Management System. All rights reserved.</span>
  <div class="footer-status">
    <span class="footer-status-dot"></span>
    System Online
  </div>
</footer>`
  };

  function injectComponentImmediate(name, selector) {
    const el = document.querySelector(selector);
    if (!el) return;
    const template = TEMPLATES[name];
    if (!template) return;
    el.outerHTML = template;
  }

  function highlightActiveSidebarLink() {
    const rawPath = window.location.pathname;
    const currentFile = rawPath.substring(rawPath.lastIndexOf("/") + 1) || "tenant-dashboard.html";

    const links = document.querySelectorAll(".tenant-sidebar .sidebar-link");
    links.forEach((link) => {
      const href = link.getAttribute("href");
      if (!href) return;
      const linkFile = href.split("?")[0].split("#")[0];

      if (linkFile === currentFile || (currentFile === "" && linkFile === "tenant-dashboard.html")) {
        link.classList.add("active");
      } else {
        link.classList.remove("active");
      }
    });
  }

  function attachLogoutHandler() {
    const logoutBtns = document.querySelectorAll("#btn-logout, .sidebar-logout");
    logoutBtns.forEach((btn) => {
      if (btn && !btn.dataset.bound) {
        btn.dataset.bound = "true";
        btn.addEventListener("click", () => {
          if (!confirm("Are you sure you want to log out?")) return;
          localStorage.removeItem("tenant_token");
          sessionStorage.removeItem("tenant_token");
          window.location.href = "login.html";
        });
      }
    });
  }

  function attachMobileSidebarToggle() {
    const toggleBtn = document.getElementById("btn-sidebar-toggle");
    const sidebar = document.getElementById("tenant-sidebar");
    if (toggleBtn && sidebar && !toggleBtn.dataset.bound) {
      toggleBtn.dataset.bound = "true";
      toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        sidebar.classList.toggle("open");
      });

      document.addEventListener("click", (e) => {
        if (!sidebar.contains(e.target) && !toggleBtn.contains(e.target)) {
          sidebar.classList.remove("open");
        }
      });
    }
  }

  function updateTenantUserInfo() {
    const token = localStorage.getItem("tenant_token") || sessionStorage.getItem("tenant_token");
    const nameEl = document.getElementById("tenant-display-name");
    const initialsEl = document.getElementById("avatar-initials");

    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      const name = payload.firstName
        ? `${payload.firstName} ${payload.lastName || ""}`.trim()
        : payload.email || "Tenant";
      const initials = name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

      if (nameEl) nameEl.textContent = name;
      if (initialsEl) initialsEl.textContent = initials;
    } catch (_) {}
  }

  function updateHeaderPageTitle() {
    const titleEl = document.getElementById("header-page-title");
    if (!titleEl) return;
    const rawPath = window.location.pathname;
    const currentFile = rawPath.substring(rawPath.lastIndexOf("/") + 1).toLowerCase();

    const titleMap = {
      "tenant-dashboard.html": "Tenant Dashboard",
      "billing-statement.html": "Billing Statement",
      "pay-now.html": "Pay Now (Digital / QR)",
      "receipts.html": "Receipt History",
      "unit-lease.html": "Unit & Lease",
      "reservation.html": "Room Reservation",
      "notifications.html": "Notifications",
      "profile.html": "Tenant Profile"
    };

    if (titleMap[currentFile]) {
      titleEl.textContent = titleMap[currentFile];
    }
  }

  function init() {
    if (!document.getElementById("tenant-sidebar")) {
      injectComponentImmediate("sidebar", '[data-component="sidebar"], #sidebar-mount');
    }
    if (!document.getElementById("tenant-top-header")) {
      injectComponentImmediate("header", '[data-component="header"], #header-mount');
    }
    if (!document.getElementById("tenant-footer")) {
      injectComponentImmediate("footer", '[data-component="footer"], #footer-mount');
    }

    highlightActiveSidebarLink();
    attachLogoutHandler();
    attachMobileSidebarToggle();
    updateTenantUserInfo();
    updateHeaderPageTitle();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
