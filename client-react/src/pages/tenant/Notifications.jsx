import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { fmtDate } from '../../lib/format.js';
import '../../styles/tenant/notifications.css';

const FILTERS = [
  { type: '', label: 'All' },
  { type: 'reminder', label: 'Reminders' },
  { type: 'billing', label: 'Billing' },
  { type: 'reservation', label: 'Reservations' },
  { type: 'announcement', label: 'Announcements' },
];

const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

const BellIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

const ClockIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

const FileIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

const SpeakerIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M3 10v4a1 1 0 0 0 1 1h3l7 4V5L7 9H4a1 1 0 0 0-1 1z" />
    <path d="M7 15v4" />
  </svg>
);

const KeyIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="M10.7 12.3 20 3M16 7l3 3M18 5l3 3" />
  </svg>
);

const TYPE_META = {
  reminder: { label: 'Reminder', Icon: ClockIcon },
  billing: { label: 'Billing', Icon: FileIcon },
  reservation: { label: 'Reservation', Icon: KeyIcon },
  announcement: { label: 'Announcement', Icon: SpeakerIcon },
};

const typeMeta = (type) => TYPE_META[type] || { label: 'Notice', Icon: BellIcon };

const EMPTY_TITLES = {
  reminder: 'No reminders yet',
  billing: 'No billing notices yet',
  reservation: 'No reservation updates yet',
  announcement: 'No announcements yet',
};

export default function Notifications() {
  const [filter, setFilter] = useState('');
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);

  // Opening the page counts as reading everything, so the header badge clears.
  useEffect(() => {
    apiFetch('/api/tenant/notifications/read-all', { method: 'POST' })
      .then(() => window.dispatchEvent(new Event('tenant-notifications-read')))
      .catch(() => {
        /* the badge stays until the next successful read */
      });
  }, []);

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

  const count = items?.length || 0;

  return (
    <div className="notifications-page">
      <section className="notifications-toolbar" aria-labelledby="notifications-heading">
        <div className="notifications-toolbar-text">
          <h1 id="notifications-heading">Notifications</h1>
          <p>Rent reminders, billing dispatches, and landlady announcements.</p>
        </div>

        <div className="notifications-tabs" role="group" aria-label="Filter notifications">
          {FILTERS.map((f) => (
            <button
              key={f.type}
              type="button"
              className={`notifications-tab${filter === f.type ? ' active' : ''}`}
              aria-pressed={filter === f.type}
              onClick={() => setFilter(f.type)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      <section className="notifications-card" aria-live="polite">
        <div className="notifications-list">
          {items === null && !failed && (
            <div className="notifications-state">Loading notifications…</div>
          )}

          {failed && (
            <div className="notifications-state notifications-state-empty">
              <span className="notifications-empty-icon"><BellIcon /></span>
              <strong>Could not load notifications</strong>
              <p>Please refresh the page and try again.</p>
            </div>
          )}

          {items !== null && !failed && items.length === 0 && (
            <div className="notifications-state notifications-state-empty">
              <span className="notifications-empty-icon"><BellIcon /></span>
              <strong>{filter ? EMPTY_TITLES[filter] : 'No notifications yet'}</strong>
              <p>
                {filter
                  ? 'Try another filter to see the rest of your notices.'
                  : 'Reminders and announcements from the landlady will appear here.'}
              </p>
            </div>
          )}

          {items !== null && !failed && items.map((n, index) => {
            const meta = typeMeta(n.type);
            const Icon = meta.Icon;
            return (
              <article className="notification-row" key={n._id || index}>
                <span className="notification-icon"><Icon /></span>

                <div className="notification-main">
                  <div className="notification-top">
                    <span className="notification-title">{n.title}</span>
                    <span className="notification-type">{meta.label}</span>
                  </div>
                  <p className="notification-msg">{n.message}</p>
                </div>

                <time className="notification-date" dateTime={n.createdAt || undefined}>
                  {fmtDate(n.createdAt)}
                </time>
              </article>
            );
          })}
        </div>

        <div className="notifications-footer">
          <span>
            {items === null
              ? 'Loading…'
              : `${count} notification${count === 1 ? '' : 's'}`}
          </span>
          <span>Newest first</span>
        </div>
      </section>
    </div>
  );
}
