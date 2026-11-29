import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { apiFetch } from '../api/client.js';
import LogoutDialog from './LogoutDialog.jsx';
import RateLimitBanner from './RateLimitBanner.jsx';
import '../styles/admin/base.css';
import '../styles/admin/layout.css';

const Icon = ({ children }) => (
  <svg className="sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

// Sidebar page -> permission area. `null` means every admin sees it.
const GROUPS = [
  {
    title: 'MAIN',
    links: [
      { page: 'dashboard', to: '/admin/dashboard', label: 'Dashboard', title: 'Dashboard', area: null,
        icon: <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1v-9.5z" /> },
      { page: 'tenants', to: '/admin/tenants', label: 'Tenants', title: 'Tenants', area: 'tenants',
        icon: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></> },
      { page: 'rooms', to: '/admin/rooms', label: 'Rooms', title: 'Rooms', area: 'rooms',
        icon: <><path d="M4 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17" /><path d="M15 9h4a1 1 0 0 1 1 1v11" /><path d="M2 21h20" /><circle cx="11" cy="12" r="1" /></> },
    ],
  },
  {
    title: 'PAYMENTS AND RECEIPTS',
    links: [
      { page: 'transactions', to: '/admin/transactions', label: 'Transactions', title: 'Transactions', area: 'payments',
        icon: <><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></> },
      { page: 'manual-payment', to: '/admin/dashboard#manual-payment', label: 'Record Payment', title: 'Record Payment', area: 'payments',
        icon: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><line x1="6" y1="12" x2="6.01" y2="12" /><line x1="18" y1="12" x2="18.01" y2="12" /></> },
      { page: 'bill-review', to: '/admin/bill-review', label: 'Tenant Bills', title: 'Tenant Bills', area: 'billing',
        icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></> },
    ],
  },
  {
    title: 'REPORTS & LOGS',
    links: [
      { page: 'reports', to: '/admin/reports', label: 'Reports', title: 'Reports', area: 'reports',
        icon: <><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></> },
      { page: 'audit-log', to: '/admin/audit-log', label: 'Audit Log', title: 'Audit Log', area: 'audit',
        icon: <><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></> },
    ],
  },
  {
    title: 'SYSTEM SETTINGS & PROFILE',
    links: [
      { page: 'technical-settings', to: '/admin/technical-settings', label: 'Technical Settings', title: 'Technical Settings', area: 'system',
        icon: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></> },
      { page: 'users', to: '/admin/users', label: 'User Management', title: 'User Management', area: 'users',
        icon: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></> },
    ],
  },
];

export default function AdminLayout() {
  const { logoutAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [admin, setAdmin] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // /api/landlady/me is the source of truth for role + areas: a demoted or
  // deactivated admin loses the sidebar (and the page) on the next load.
  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/landlady/me')
      .then((data) => {
        if (!cancelled) setAdmin(data?.admin || null);
      })
      .catch(() => {
        /* network failure: leave every link visible, the API still returns 403 */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isOwner = admin?.role === 'owner';
  const permissions = admin?.permissions || [];

  // Bell badge: refresh on every navigation and once a minute while the tab is open.
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      apiFetch('/api/landlady/notifications')
        .then((data) => {
          if (!cancelled) setUnread(data.unreadCount || 0);
        })
        .catch(() => {
          /* badge is cosmetic: a failed poll leaves the last count */
        });
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener('focus', load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [location.pathname]);

  // Tenants admins also get Rooms: they need the unit list to assign a room.
  const hasArea = (area) =>
    isOwner || permissions.includes(area) || (area === 'rooms' && permissions.includes('tenants'));

  // User Management is owner-only; everything else follows the area list.
  const visible = (link) => {
    if (link.area === 'users') return isOwner;
    if (link.area && !hasArea(link.area)) return false;
    return true;
  };

  const groups = GROUPS.map((group) => ({ ...group, links: group.links.filter(visible) })).filter(
    (group) => group.links.length > 0
  );

  // UI hiding is not security - the server also answers 403.
  useEffect(() => {
    if (!admin) return;
    const path = location.pathname;
    if (path === '/admin/users' && !isOwner) navigate('/admin/dashboard', { replace: true });
    if (path === '/admin/rooms' && !hasArea('rooms')) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [admin, hasArea, location.pathname, navigate]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, location.hash]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await apiFetch('/api/landlady/logout', { method: 'POST' });
    } catch {
      /* the local session is cleared either way */
    }
    logoutAdmin();
    navigate('/login', { replace: true });
  };

  const isActive = (link) => {
    const [path, hash] = link.to.split('#');
    if (location.pathname !== path) return false;
    if (hash) return location.hash === `#${hash}`;
    return path !== '/admin/dashboard' || location.hash !== '#manual-payment';
  };

  const allLinks = GROUPS.flatMap((group) => group.links);
  const pageTitle =
    allLinks.find((link) => isActive(link))?.title ||
    (location.pathname === '/admin/notifications' ? 'Notifications' : 'Admin Portal');

  const displayName = admin?.fullName || 'Administrator';
  const initials =
    displayName
      .split(/[^A-Za-z]+/)
      .filter(Boolean)
      .map((word) => word[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'AD';

  return (
    <div className="admin-layout">
      <RateLimitBanner />
      <aside className={`app-sidebar${sidebarOpen ? ' sidebar-open' : ''}`} aria-label="Admin Sidebar Navigation">
        <Link to="/admin/dashboard" className="sidebar-brand" title="Emerita Admin Portal">
          <div className="sidebar-brand-info">
            <div className="sidebar-brand-name">EMERITA LADIES' BOARDING HOUSE</div>
            <div className="sidebar-brand-badge">ADMIN PANEL</div>
          </div>
        </Link>

        <div className="sidebar-nav-scroll">
          {groups.map((group) => (
            <div className="sidebar-group" key={group.title}>
              <div className="sidebar-group-title">{group.title}</div>
              <nav className="sidebar-menu">
                {group.links.map((link) => (
                  <Link
                    key={link.page}
                    to={link.to}
                    data-page={link.page}
                    title={link.title}
                    className={`sidebar-link${isActive(link) ? ' active' : ''}`}
                  >
                    <Icon>{link.icon}</Icon>
                    <span className="sidebar-link-text">{link.label}</span>
                  </Link>
                ))}
              </nav>
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <button type="button" className="sidebar-link sidebar-logout" onClick={() => setLogoutOpen(true)} title="Log out of Admin Portal">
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

      <div className="main-wrapper">
        <header className="top-header" aria-label="Admin Top Bar">
          <div className="top-header-left">
            <button
              type="button"
              className="sidebar-toggle-btn"
              aria-label="Toggle navigation menu"
              title="Toggle Menu"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <span className="header-page-title">{pageTitle}</span>
          </div>

          <div className="top-header-right">
            <Link
              to="/admin/notifications"
              className="header-icon-btn"
              aria-label="Notifications"
              title="Notifications"
            >
              <svg className="header-bell-icon" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z" />
              </svg>
              {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
            </Link>

            <Link to="/admin/users" className="header-profile-chip" title="User Management">
              <div className="header-avatar-circle">{initials}</div>
              <span className="header-user-name">{displayName}</span>
            </Link>
          </div>
        </header>

        <main className="app-main">
          <Outlet />
        </main>

        <footer className="app-footer">
          <span>
            © 2026 <span className="footer-brand">Emerita Lady's Boardinghouse</span> Payment Management
            System. All rights reserved.
          </span>
          <div className="footer-status">
            <span className="footer-status-dot" />
            System Online
          </div>
        </footer>
      </div>

      <LogoutDialog
        open={logoutOpen}
        busy={loggingOut}
        message="You'll need to sign in again to manage the boarding house."
        onCancel={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}
