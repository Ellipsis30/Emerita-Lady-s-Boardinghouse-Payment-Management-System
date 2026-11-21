import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { apiFetch } from '../api/client.js';
import { ToastProvider } from './Toast.jsx';
import LogoutDialog from './LogoutDialog.jsx';
import RateLimitBanner from './RateLimitBanner.jsx';
import '../styles/shared/tokens.css';
import '../styles/tenant/tenant-layout.css';
import '../styles/tenant/dashboard.css';
import '../styles/tenant/pages.css';

const NAV = [
  { to: '/dashboard', page: 'dashboard', label: 'Dashboard', title: 'Dashboard',
    icon: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></> },
  { to: '/billing-statement', page: 'statement', label: 'Billing Statement', title: 'Billing Statement',
    icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></> },
  { to: '/pay-now', page: 'pay-now', label: 'Pay Now', title: 'Pay Now',
    icon: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><line x1="6" y1="12" x2="6.01" y2="12" /><line x1="18" y1="12" x2="18.01" y2="12" /></> },
  { to: '/unit-lease', page: 'lease', label: 'Unit & Lease', title: 'Unit & Lease',
    icon: <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1v-9.5z" /> },
  { to: '/receipts', page: 'receipts', label: 'Receipt History', title: 'Receipt History',
    icon: <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2z" /> },
  { to: '/reservation', page: 'reservation', label: 'Room Reservation', title: 'Room Reservation',
    icon: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></> },
  { to: '/notifications', page: 'notifications', label: 'Notification', title: 'Notifications',
    icon: <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></> },
];

const PROFILE_NAV = { to: '/profile', page: 'profile', label: 'Profile', title: 'Profile',
  icon: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></> };

const Icon = ({ children }) => (
  <svg className="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export default function TenantLayout() {
  const { tenantUser, logoutTenant } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [unread, setUnread] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [tenantUser?.avatar]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Bell dot: refresh on navigation and once a minute while the tab is open.
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      apiFetch('/api/tenant/notifications')
        .then((data) => {
          if (cancelled) return;
          const items = data?.notifications || [];
          setUnread(items.filter((n) => !n.isRead).length);
        })
        .catch(() => {
          /* the dot is cosmetic: a failed poll keeps the last state */
        });
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener('focus', load);
    // The notifications page marks everything read; clear the badge without waiting for the poll.
    const clear = () => setUnread(0);
    window.addEventListener('tenant-notifications-read', clear);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener('tenant-notifications-read', clear);
    };
  }, [location.pathname]);

  const current = [...NAV, PROFILE_NAV].find((item) => item.to === location.pathname);
  const isDashboard = location.pathname === '/dashboard';
  const pageTitle = isDashboard ? 'Welcome!' : current ? current.title : 'Tenant Portal';
  const displayName = tenantUser?.name || 'Tenant';
  const firstInitial = (tenantUser?.firstName || '').trim().charAt(0).toUpperCase();
  const lastName = (tenantUser?.lastName || '').trim();
  const headerName = firstInitial && lastName ? `${firstInitial}. ${lastName}` : displayName;
  const initials =
    `${tenantUser?.firstName?.[0] || ''}${tenantUser?.lastName?.[0] || ''}`.toUpperCase() ||
    displayName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

  const handleLogout = async () => {
    setLoggingOut(true);
    // Revoke the server session; a failed call must not trap the tenant in the app.
    try {
      await apiFetch('/api/tenant/auth/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    logoutTenant();
    navigate('/login', { replace: true });
  };

  const link = (item) => (
    <NavLink
      key={item.to}
      to={item.to}
      className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
      title={item.title}
    >
      <Icon>{item.icon}</Icon>
      <span className="sidebar-link-text">{item.label}</span>
    </NavLink>
  );

  return (
    <ToastProvider>
    <div className="tenant-layout">
      <RateLimitBanner />
      <aside
        className={`tenant-sidebar${sidebarOpen ? ' open' : ''}`}
        id="tenant-sidebar"
        aria-label="Tenant Sidebar Navigation"
      >
        <Link to="/dashboard" className="sidebar-brand" title="Emerita Tenant Portal">
          <div className="sidebar-brand-info">
            <div className="sidebar-brand-name">Emerita Ladies' Boarding House</div>
            <div className="sidebar-brand-badge">Tenant Portal</div>
          </div>
        </Link>

        <div className="sidebar-nav-scroll">
          <div className="sidebar-group">
            <div className="sidebar-group-title">NAVIGATION</div>
            <nav className="sidebar-menu">{NAV.map(link)}</nav>
          </div>
          <div className="sidebar-group">
            <div className="sidebar-group-title">ACCOUNT</div>
            <nav className="sidebar-menu">{link(PROFILE_NAV)}</nav>
          </div>
        </div>

        <div className="sidebar-bottom">
          <button type="button" className="sidebar-link sidebar-logout" onClick={() => setLogoutOpen(true)} title="Log out of Tenant Portal">
            <Icon>
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </Icon>
            <span className="sidebar-link-text">Log Out</span>
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      )}

      <div className="tenant-main-wrapper">
        <header className="tenant-top-header" aria-label="Tenant Top Bar">
          <div className="tenant-header-left">
            <button
              type="button"
              className="sidebar-toggle-btn"
              aria-label="Toggle navigation menu"
              title="Toggle Menu"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <span className={`header-page-title${isDashboard ? ' is-welcome' : ''}`}>{pageTitle}</span>
          </div>

          <div className="tenant-header-right">
            <Link
              to="/notifications"
              className="header-icon-btn"
              aria-label={unread > 0 ? `Notifications (${unread} unread)` : 'Notifications'}
              title="Notifications & Due Date Alerts"
            >
              <svg className="header-bell-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
            </Link>

            <Link to="/profile" className="header-profile-chip" title="View Profile">
              <div className="header-avatar-circle">
                {tenantUser?.avatar && !avatarFailed ? (
                  <img src={tenantUser.avatar} alt="" onError={() => setAvatarFailed(true)} />
                ) : (
                  initials
                )}
              </div>
              <span className="header-user-name">{headerName}</span>
            </Link>
          </div>
        </header>

        <main className="tenant-app-main">
          <Outlet />
        </main>

        <footer className="tenant-footer">
          <span>© 2026 <span className="footer-brand">Emerita Lady's Boardinghouse</span> Payment Management System. All rights reserved.</span>
          <div className="footer-status">
            <span className="footer-status-dot" />
            System Online
          </div>
        </footer>
      </div>

      <LogoutDialog
        open={logoutOpen}
        busy={loggingOut}
        message="You'll need to sign in again to view your bills, receipts, and lease."
        onCancel={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
    </ToastProvider>
  );
}
