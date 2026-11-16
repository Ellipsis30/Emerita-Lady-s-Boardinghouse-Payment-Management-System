import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { fmtDate } from '../../lib/format.js';

const FILTERS = [
  { type: '', label: 'All' },
  { type: 'reminder', label: 'Reminders' },
  { type: 'billing', label: 'Billing Dispatches' },
  { type: 'announcement', label: 'Announcements' },
];

const TYPE_STYLES = {
  reminder: { icon: '⏰', bg: '#fef3c7', badge: { background: '#fef3c7', color: '#d97706' } },
  billing: { icon: '🧾', bg: '#ecfdf5', badge: { background: '#ecfdf5', color: '#059669' } },
  announcement: { icon: '📢', bg: '#eff6ff', badge: { background: '#eff6ff', color: '#2563eb' } },
  default: { icon: '🔔', bg: '#ede9fe', badge: { background: '#e0e7ff', color: 'var(--indigo)' } },
};

export default function Notifications() {
  const [filter, setFilter] = useState('');
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setFailed(false);
    apiFetch(`/api/tenant/notifications${filter ? `?type=${encodeURIComponent(filter)}` : ''}`)
      .then((data) => {
        if (!cancelled) setItems(data?.notifications || []);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [filter]);

  return (
    <div className="page-card" style={{ maxWidth: 820 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>Notification Log</h1>
        <span className="badge" style={{ background: '#e0e7ff', color: 'var(--indigo)' }}>
          {items ? items.length : 0} {items && items.length === 1 ? 'item' : 'items'}
        </span>
      </div>
      <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 18 }}>
        Past rent reminders, billing dispatches, and landlady announcements
      </p>

      <div className="filter-tabs" style={{ marginBottom: 16 }}>
        {FILTERS.map((f) => (
          <button
            key={f.type}
            type="button"
            className={`filter-tab${filter === f.type ? ' active' : ''}`}
            onClick={() => setFilter(f.type)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div>
        {items === null && (
          <div style={{ textAlign: 'center', padding: '30px 0' }}>
            <div className="skeleton" style={{ width: '100%', height: 44, marginBottom: 10 }} />
            <div className="skeleton" style={{ width: '100%', height: 44 }} />
          </div>
        )}

        {failed && (
          <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--muted)', fontSize: 13 }}>
            Could not load notifications. Make sure the server is running.
          </div>
        )}

        {items && !failed && items.length === 0 && (
          <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--muted)', fontSize: 13 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>📭</div>
            No notifications found{filter ? ` for "${filter}"` : ''}.
          </div>
        )}

        {items && !failed &&
          items.map((n, index) => {
            const style = TYPE_STYLES[n.type] || TYPE_STYLES.default;
            return (
              <div className="notif-item" key={n._id || index}>
                <div className="notif-icon-box" style={{ background: style.bg }}>{style.icon}</div>
                <div className="notif-content">
                  <div className="notif-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="notif-title">{n.title}</span>
                      <span className="badge" style={{ ...style.badge, fontSize: 10, textTransform: 'capitalize' }}>
                        {n.type}
                      </span>
                    </div>
                    <span className="notif-time">{fmtDate(n.createdAt)}</span>
                  </div>
                  <div className="notif-msg">{n.message}</div>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
