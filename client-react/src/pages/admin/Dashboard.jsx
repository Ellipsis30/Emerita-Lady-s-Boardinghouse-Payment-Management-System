import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import useExportDownload from '../../lib/useExportDownload.js';
import { fmtDateShort, peso } from '../../lib/format.js';
import '../../styles/admin/dashboard.css';

const TABS = [
  { key: 'calendar', label: 'Rent Calendar' },
  { key: 'reminders', label: 'Payment Reminders' },
  { key: 'records', label: 'Tenant Records' },
  { key: 'reservations', label: 'Room Reservations' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'manual-payment', label: 'Record Payment' },
];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const dateKey = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

const todayInput = () => new Date().toISOString().split('T')[0];

const DashIcon = ({ children, size = 15 }) => (
  <svg
    className="dash-icon"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const DASH_ICONS = {
  refresh: (
    <>
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </>
  ),
  externalLink: (
    <>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </>
  ),
  alertTriangle: (
    <>
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </>
  ),
  check: <polyline points="20 6 9 17 4 12" />,
  x: (
    <>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </>
  ),
  send: (
    <>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </>
  ),
  mail: (
    <>
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
      <polyline points="22 6 12 13 2 6" />
    </>
  ),
  eye: (
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  door: (
    <>
      <path d="M13 4h3a2 2 0 0 1 2 2v14" />
      <path d="M2 20h3" />
      <path d="M13 20h9" />
      <path d="M10 12v.01" />
      <path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561z" />
    </>
  ),
  unlock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
    </>
  ),
};

export default function AdminDashboard() {
  const location = useLocation();
  const [tab, setTab] = useState('calendar');
  const [alert, setAlert] = useState(null);
  const alertTimer = useRef(null);

  const showAlert = useCallback((message, ok = false) => {
    setAlert({ message, ok });
    clearTimeout(alertTimer.current);
    alertTimer.current = setTimeout(() => setAlert(null), 4000);
  }, []);

  useEffect(() => () => clearTimeout(alertTimer.current), []);

  // #manual-payment in the URL (sidebar "Record Payment") opens that tab.
  useEffect(() => {
    const hash = location.hash.replace('#', '');
    if (TABS.some((t) => t.key === hash)) setTab(hash);
  }, [location.hash]);

  return (
    <div className="admin-dashboard">
      {alert && (
        <div id="alert-box" className={`alert ${alert.ok ? 'alert-success' : 'alert-error'}`} role="alert">
          {alert.message}
        </div>
      )}

      <div className="dashboard-module-tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`dash-subtab${tab === item.key ? ' active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'calendar' && <CalendarSection showAlert={showAlert} />}
      {tab === 'reminders' && <RemindersSection showAlert={showAlert} />}
      {tab === 'records' && <RecordsSection showAlert={showAlert} />}
      {tab === 'reservations' && <ReservationsSection showAlert={showAlert} />}
      {tab === 'transactions' && <TransactionsSection />}
      {tab === 'manual-payment' && <ManualPaymentSection showAlert={showAlert} onRecorded={() => setTab('transactions')} />}
    </div>
  );
}

/* ── Rent calendar ─────────────────────────────────────────────── */

function CalendarSection({ showAlert }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  });
  const [dueDates, setDueDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [gcal, setGcal] = useState({ enabled: true, id: '' });
  const [showEmbed, setShowEmbed] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncedBill, setSyncedBill] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/landlady/calendar?year=${cursor.year}&month=${cursor.month}`);
      setDueDates(data.dueDates || []);
      setGcal({ enabled: data.googleCalendarEnabled !== false, id: data.googleCalendarId || '' });
      setSelectedDate((current) =>
        current && current.startsWith(`${cursor.year}-${String(cursor.month).padStart(2, '0')}`)
          ? current
          : dateKey(new Date(Date.UTC(cursor.year, cursor.month - 1, 1)))
      );
    } catch (err) {
      showAlert(err.message || 'Could not connect to the server.');
      setDueDates([]);
    }
  }, [cursor, showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const shiftMonth = (delta) => {
    setSelectedDate(null);
    setCursor(({ year, month }) => {
      const next = new Date(Date.UTC(year, month - 1 + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 };
    });
  };

  const syncAll = async () => {
    if (!gcal.enabled) {
      showAlert('Google Calendar External API is currently disabled via technical settings.');
      return;
    }
    setSyncingAll(true);
    try {
      const data = await apiFetch('/api/landlady/calendar/sync-all', {
        method: 'POST',
        body: { year: cursor.year, month: cursor.month },
      });
      showAlert(data.mode === 'pending_credentials' ? data.message : data.message, data.mode !== 'pending_credentials');
    } catch (err) {
      showAlert(err.message);
    } finally {
      setSyncingAll(false);
    }
  };

  const syncOne = async (billingId) => {
    if (!gcal.enabled) {
      showAlert('Google Calendar External API is currently disabled via technical settings.');
      return;
    }
    try {
      const data = await apiFetch('/api/landlady/calendar/sync-one', {
        method: 'POST',
        body: { billingId },
      });
      if (data.mode === 'pending_credentials') {
        showAlert(data.message);
        return;
      }
      setSyncedBill(billingId);
      setTimeout(() => setSyncedBill(null), 3000);
      showAlert(data.message || 'Synced to Google Calendar.', true);
    } catch (err) {
      showAlert(err.message);
    }
  };

  const byDate = new Map();
  dueDates.forEach((item) => {
    const key = dateKey(new Date(item.dueDate));
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(item);
  });

  const firstWeekday = new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month, 0)).getUTCDate();
  const selectedItems = dueDates.filter((item) => dateKey(new Date(item.dueDate)) === selectedDate);
  const embedUrl = gcal.id
    ? `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(gcal.id)}&ctz=Asia%2FManila`
    : 'https://calendar.google.com/calendar/embed?src=en.philippines%23holiday%40group.v.calendar.google.com&ctz=Asia%2FManila';
  const openUrl = gcal.id
    ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(gcal.id)}`
    : 'https://calendar.google.com';

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Rent calendar</h1>
          <div className="subheading">Monthly due dates and tenant payment status</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-action btn-outline"
            onClick={syncAll}
            disabled={syncingAll}
            title="Push all tenant due dates for this month directly to the registered Google Calendar"
          >
            <DashIcon size={14}>{DASH_ICONS.refresh}</DashIcon>
            <span>{syncingAll ? 'Syncing with Google API…' : 'Sync All to Calendar'}</span>
          </button>
          <button type="button" className="btn-action btn-outline" onClick={() => setShowEmbed((open) => !open)}>
            <DashIcon size={14}>{showEmbed ? DASH_ICONS.x : DASH_ICONS.calendar}</DashIcon>
            <span>{showEmbed ? 'Hide Google Calendar View' : 'View Calendar'}</span>
          </button>
        </div>
      </div>

      {showEmbed && (
        <div className="card-box gcal-card">
          <div className="card-header" style={{ borderBottom: 'none', paddingBottom: 12 }}>
            <div>
              <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <DashIcon size={16}>{DASH_ICONS.calendar}</DashIcon>
                <span>Google Calendar — Live Sync</span>
                <span className={`status-pill ${gcal.enabled ? 'approved' : 'rejected'}`}>
                  {gcal.enabled ? 'Active (External API)' : 'Kill Switch Active (Disabled)'}
                </span>
              </div>
              <div className="card-desc">
                Events are pushed directly to the registered Calendar ID via Service Account. Controlled via Technical Settings Kill Switch.
              </div>
              {gcal.enabled && (
                <div className="gcal-id-chip">
                  {gcal.id || '(Calendar ID not configured)'}
                </div>
              )}
            </div>
            {gcal.enabled && (
              <div>
                <a href={openUrl} target="_blank" rel="noopener noreferrer" className="btn-action btn-outline">
                  <DashIcon size={14}>{DASH_ICONS.externalLink}</DashIcon>
                  <span>Open in Google Calendar</span>
                </a>
              </div>
            )}
          </div>

          {gcal.enabled ? (
            <div className="gcal-frame-wrap">
              <iframe src={embedUrl} title="Google Calendar" style={{ border: 0, width: '100%', height: 500 }} frameBorder="0" scrolling="no" />
            </div>
          ) : (
            <div className="gcal-disabled-box">
              <div className="gcal-disabled-title">
                <DashIcon size={18}>{DASH_ICONS.alertTriangle}</DashIcon>
                <span>Google Calendar External API Disabled</span>
              </div>
              <p style={{ fontSize: 13, maxWidth: 550, margin: '0 auto 14px' }}>
                The Google Calendar service and synchronization endpoints have been suspended by the administrator technical kill switch.
              </p>
              <Link to="/admin/technical-settings" className="btn-action btn-primary">
                Go to Technical Settings to Re-enable
              </Link>
            </div>
          )}
        </div>
      )}

      <section className="calendar-layout" aria-label="Rent due date calendar">
        <div className="calendar-panel">
          <div className="calendar-toolbar">
            <div className="month-label">{`${MONTHS[cursor.month - 1]} ${cursor.year}`}</div>
            <div className="month-controls">
              <button className="icon-button" type="button" title="Previous month" aria-label="Previous month" onClick={() => shiftMonth(-1)}>‹</button>
              <button className="icon-button" type="button" title="Next month" aria-label="Next month" onClick={() => shiftMonth(1)}>›</button>
            </div>
          </div>
          <div className="weekdays" aria-hidden="true">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <span className="weekday" key={day}>{day}</span>
            ))}
          </div>
          <div className="calendar-grid" aria-live="polite">
            {Array.from({ length: firstWeekday }, (_, i) => (
              <button className="day-cell" disabled aria-hidden="true" key={`blank-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const key = dateKey(new Date(Date.UTC(cursor.year, cursor.month - 1, day)));
              const items = byDate.get(key) || [];
              return (
                <button
                  key={key}
                  className={`day-cell${key === selectedDate ? ' selected' : ''}`}
                  type="button"
                  aria-label={`${key}${items.length ? `, ${items.length} tenants due` : ''}`}
                  aria-pressed={key === selectedDate}
                  onClick={() => setSelectedDate(key)}
                >
                  <span className="day-number">{day}</span>
                  <span className="day-count">{items.length ? `${items.length} due` : ''}</span>
                  <span className="day-markers">
                    {items.map((item, index) => (
                      <i className={`marker ${item.status}`} aria-hidden="true" key={index} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="legend">
            <span><i className="marker" /> Paid</span>
            <span><i className="marker unpaid" /> Unpaid</span>
            <span><i className="marker overdue" /> Overdue</span>
          </div>
        </div>

        <aside className="day-detail" aria-live="polite">
          <div className="detail-date">
            {new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString('en', {
              weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
            })}
          </div>
          <div className="detail-count">
            {selectedItems.length} tenant{selectedItems.length === 1 ? '' : 's'} due
          </div>
          {selectedItems.length === 0 && <div className="empty">No tenants are due on this date.</div>}
          {selectedItems.map((item) => {
            const tenant = item.tenant || {};
            const name = [tenant.firstName, tenant.lastName].filter(Boolean).join(' ') || 'Tenant';
            return (
              <div className="tenant-row" key={item.billingId}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div className="tenant-name">{name}</div>
                    <div className="tenant-meta">
                      <span>{Number(item.amountDue || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' })}</span>
                      <span className={`status ${item.status}`}>{item.status}</span>
                    </div>
                  </div>
                  <button
                    className={`btn-action btn-sm ${syncedBill === item.billingId ? 'btn-green' : 'btn-outline'}`}
                    type="button"
                    onClick={() => syncOne(item.billingId)}
                    title="Sync this bill directly to Google Calendar"
                  >
                    <DashIcon size={13}>{syncedBill === item.billingId ? DASH_ICONS.check : DASH_ICONS.refresh}</DashIcon>
                    <span>{syncedBill === item.billingId ? 'Synced' : 'Sync'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </aside>
      </section>
    </section>
  );
}

/* ── Payment reminders ────────────────────────────────────────── */

function RemindersSection({ showAlert }) {
  const [unpaid, setUnpaid] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [history, setHistory] = useState(null);
  const [sendingAll, setSendingAll] = useState(false);

  const load = useCallback(async () => {
    setUnpaid(null);
    try {
      const data = await apiFetch('/api/landlady/reminders/unpaid');
      setUnpaid(data.tenants || []);
      setCooldown(data.cooldownHours || 0);
    } catch (err) {
      setUnpaid([]);
      showAlert(`Error loading unpaid list: ${err.message}`);
    }
    try {
      const data = await apiFetch('/api/landlady/reminders/history?limit=10');
      setHistory(data.reminders || []);
    } catch {
      setHistory([]);
    }
  }, [showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const sendOne = async (tenant) => {
    const note = window.prompt(`Send payment reminder email to ${tenant.name}?\nOptional note (or leave blank):`, '');
    if (note === null) return;
    try {
      await apiFetch(`/api/landlady/reminders/send/${tenant.id}`, { method: 'POST', body: { note } });
      showAlert(`✓ Reminder sent to ${tenant.name}!`, true);
      load();
    } catch (err) {
      showAlert(err.message);
    }
  };

  const sendAll = async () => {
    if (!window.confirm('Send payment reminder emails to ALL tenants with unpaid bills?')) return;
    setSendingAll(true);
    try {
      const data = await apiFetch('/api/landlady/reminders/send-all', { method: 'POST', body: {} });
      showAlert(`✓ ${data.message}`, true);
      load();
    } catch (err) {
      showAlert(err.message);
    } finally {
      setSendingAll(false);
    }
  };

  return (
    <section>
      <div className="card-box">
        <div className="card-header">
          <div>
            <div className="card-title">Tenants With Unpaid Bills</div>
            <div className="card-desc">Send payment reminders via email (saved automatically to the tenant's notification log).</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-action btn-outline" type="button" onClick={load}>
              <DashIcon size={14}>{DASH_ICONS.refresh}</DashIcon>
              <span>Refresh</span>
            </button>
            <button className="btn-action btn-primary" type="button" onClick={sendAll} disabled={sendingAll}>
              <DashIcon size={14}>{DASH_ICONS.send}</DashIcon>
              <span>{sendingAll ? 'Sending…' : 'Send Reminder to All'}</span>
            </button>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tenant Name</th><th>Email</th><th>Unpaid Bills</th><th>Total Due</th>
                <th>Earliest Due</th><th>Cooldown Status</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {unpaid === null && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>Loading unpaid tenants…</td></tr>
              )}
              {unpaid?.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>All tenants are up to date. No unpaid bills.</td></tr>
              )}
              {unpaid?.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.name}</strong></td>
                  <td>{t.email || 'No email'}</td>
                  <td><span className="status-pill unpaid">{t.unpaidBills} unpaid</span></td>
                  <td><strong>{peso(t.totalDue)}</strong></td>
                  <td>
                    {fmtDateShort(t.earliestDueDate)}{' '}
                    {t.overdue && <span style={{ color: 'var(--a-red)', fontWeight: 700 }}>(Overdue)</span>}
                  </td>
                  <td>
                    {t.canRemind
                      ? <span style={{ color: 'var(--a-green)', fontWeight: 600 }}>Ready</span>
                      : <span style={{ color: 'var(--a-muted)' }}>Cooldown ({cooldown}h)</span>}
                  </td>
                  <td>
                    <button className="btn-action btn-primary btn-sm" type="button" disabled={!t.canRemind} onClick={() => sendOne(t)}>
                      <DashIcon size={13}>{DASH_ICONS.mail}</DashIcon>
                      <span>Send Reminder</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-box">
        <div className="card-header">
          <div>
            <div className="card-title">Sent Reminder History</div>
            <div className="card-desc">Audit trail of payment notices and notifications sent to tenants.</div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date Sent</th><th>Tenant</th><th>Title</th><th>Message Snippet</th>
                <th>Bills Count</th><th>Tenant Status</th>
              </tr>
            </thead>
            <tbody>
              {history === null && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 20 }}>Loading reminder history…</td></tr>
              )}
              {history?.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 20 }}>No sent reminder history yet.</td></tr>
              )}
              {history?.map((r, index) => (
                <tr key={`${r.sentAt}-${index}`}>
                  <td>{fmtDateShort(r.sentAt)}</td>
                  <td>
                    <strong>{r.tenant?.name || 'Tenant'}</strong>
                    <br /><small style={{ color: 'var(--a-muted)' }}>{r.tenant?.email || ''}</small>
                  </td>
                  <td>{r.title}</td>
                  <td style={{ maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.message}</td>
                  <td>{r.billCount} bills</td>
                  <td>
                    {r.readByTenant
                      ? <span style={{ color: 'var(--a-green)' }}>Read</span>
                      : <span style={{ color: 'var(--a-muted)' }}>Unread</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ── Tenant records ───────────────────────────────────────────── */

function RecordsSection({ showAlert }) {
  const [tenants, setTenants] = useState(null);
  const [details, setDetails] = useState(null);
  const [assign, setAssign] = useState(null);

  const load = useCallback(async () => {
    setTenants(null);
    try {
      const data = await apiFetch('/api/landlady/tenants');
      setTenants(data.tenants || []);
    } catch (err) {
      setTenants([]);
      showAlert(`Error: ${err.message}`);
    }
  }, [showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetails = async (tenant) => {
    setDetails({ tenant, loading: true });
    try {
      const data = await apiFetch(`/api/landlady/tenants/${tenant.id}`);
      setDetails({ ...data, loading: false });
    } catch (err) {
      setDetails({ tenant, loading: false, error: err.message });
    }
  };

  const openAssign = async (tenant) => {
    setAssign({ tenant, units: null, unitId: '', startDate: todayInput(), endDate: '', rent: '', deposit: '' });
    const plus6 = new Date();
    plus6.setMonth(plus6.getMonth() + 6);
    try {
      const data = await apiFetch('/api/landlady/units');
      const units = (data.units || []).filter((u) => u.status === 'available');
      const first = units[0];
      setAssign({
        tenant,
        units,
        unitId: first?.id || '',
        startDate: todayInput(),
        endDate: plus6.toISOString().slice(0, 10),
        rent: first?.monthlyRent ?? '',
        deposit: first?.monthlyRent ?? '',
      });
    } catch {
      setAssign((prev) => ({ ...prev, units: [] }));
    }
  };

  const submitAssign = async () => {
    if (!assign.unitId) {
      window.alert('Please select a room unit.');
      return;
    }
    if (!assign.endDate) {
      window.alert('Please select a lease end date.');
      return;
    }
    try {
      const data = await apiFetch(`/api/landlady/tenants/${assign.tenant.id}/unit`, {
        method: 'PUT',
        body: {
          unitId: assign.unitId,
          startDate: assign.startDate,
          endDate: assign.endDate,
          monthlyRent: Number(assign.rent),
          deposit: Number(assign.deposit),
        },
      });
      showAlert(`✓ ${data.message}`, true);
      setAssign(null);
      load();
    } catch (err) {
      window.alert(err.message);
    }
  };

  return (
    <section>
      <div className="card-box">
        <div className="card-header">
          <div>
            <div className="card-title">Active Tenant Profiles &amp; Room Assignments</div>
            <div className="card-desc">View full tenant history, edit contact details, assign/move room units, or manage active status.</div>
          </div>
          <button className="btn-action btn-outline" type="button" onClick={load}>
            <DashIcon size={14}>{DASH_ICONS.refresh}</DashIcon>
            <span>Refresh List</span>
          </button>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tenant Name</th><th>Email &amp; Phone</th><th>Assigned Unit</th>
                <th>Status</th><th>Bill Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants === null && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>Loading tenant records…</td></tr>
              )}
              {tenants?.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>No tenant records found.</td></tr>
              )}
              {tenants?.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.name}</strong></td>
                  <td>
                    {t.email}<br /><small style={{ color: 'var(--a-muted)' }}>{t.phone || 'No phone'}</small>
                  </td>
                  <td>
                    {t.unit
                      ? <><strong style={{ color: 'var(--a-teal)' }}>{t.unit.unitNumber}</strong> <small>({t.unit.roomType || ''})</small></>
                      : <span style={{ color: 'var(--a-muted)' }}>Not assigned</span>}
                  </td>
                  <td>
                    {t.isActive !== false
                      ? <span className="status-pill approved">Active</span>
                      : <span className="status-pill rejected">Deactivated</span>}
                  </td>
                  <td><span className={`status-pill ${t.billStatus}`}>{t.billStatus}</span></td>
                  <td>
                    <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <button className="btn-action btn-outline btn-sm" type="button" onClick={() => openDetails(t)}>
                        <DashIcon size={13}>{DASH_ICONS.eye}</DashIcon>
                        <span>View History</span>
                      </button>
                      <button className="btn-action btn-primary btn-sm" type="button" onClick={() => openAssign(t)}>
                        <DashIcon size={13}>{DASH_ICONS.door}</DashIcon>
                        <span>Assign Unit</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {details && (
        <div className="modal-overlay show" onClick={(e) => e.target === e.currentTarget && setDetails(null)}>
          <div className="modal-card">
            <div className="modal-title">{details.tenant?.name || 'Tenant Details'}</div>
            <div className="modal-subtitle">
              {details.tenant?.email} • {details.tenant?.phone || 'No phone registered'}
            </div>

            <div className="details-summary-box">
              {details.loading && 'Loading record details…'}
              {details.error && <span style={{ color: 'var(--a-red)' }}>Error loading record: {details.error}</span>}
              {!details.loading && !details.error && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div><strong>Registered:</strong> {fmtDateShort(details.tenant?.registeredAt)}</div>
                  <div>
                    <strong>Record Status:</strong>{' '}
                    {details.tenant?.isActive
                      ? <span style={{ color: 'var(--a-green)', fontWeight: 700 }}>Active</span>
                      : <span style={{ color: 'var(--a-red)', fontWeight: 700 }}>Deactivated</span>}
                  </div>
                  <div>
                    <strong>Current Room:</strong>{' '}
                    {details.currentUnit ? `${details.currentUnit.unitNumber} (${details.currentUnit.roomType})` : 'None assigned'}
                  </div>
                  <div><strong>Current Rent:</strong> {details.currentUnit ? peso(details.currentUnit.monthlyRent) : '—'}</div>
                </div>
              )}
            </div>

            <div style={{ marginBottom: 16 }}>
              <h4 style={{ fontSize: 13, marginBottom: 8, color: 'var(--a-ink)' }}>Stay &amp; Lease History</h4>
              <div className="table-responsive">
                <table className="data-table" style={{ fontSize: 12 }}>
                  <thead><tr><th>Unit</th><th>Period</th><th>Monthly Rent</th><th>Status</th></tr></thead>
                  <tbody>
                    {!details.loading && !(details.stayHistory || []).length && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--a-muted)' }}>No lease records found.</td></tr>
                    )}
                    {(details.stayHistory || []).map((l, i) => (
                      <tr key={i}>
                        <td><strong>{l.unit?.unitNumber || '—'}</strong></td>
                        <td>{fmtDateShort(l.startDate)} → {fmtDateShort(l.endDate)}</td>
                        <td>{peso(l.monthlyRent)}</td>
                        <td><span className={`status-pill ${l.status}`}>{l.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <h4 style={{ fontSize: 13, marginBottom: 8, color: 'var(--a-ink)' }}>Recent Payments &amp; Bills</h4>
              <div className="table-responsive">
                <table className="data-table" style={{ fontSize: 12 }}>
                  <thead><tr><th>Reference</th><th>Type</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    {!details.loading && !(details.payments || []).length && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--a-muted)' }}>No payment records found.</td></tr>
                    )}
                    {(details.payments || []).map((p, i) => (
                      <tr key={i}>
                        <td><code>{p.referenceNumber}</code></td>
                        <td>{p.type} ({p.method})</td>
                        <td><strong>{peso(p.amount)}</strong></td>
                        <td><span className={`status-pill ${p.status}`}>{p.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn-action btn-outline" type="button" onClick={() => setDetails(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {assign && (
        <div className="modal-overlay show" onClick={(e) => e.target === e.currentTarget && setAssign(null)}>
          <div className="modal-card">
            <div className="modal-title">Assign or Move Room Unit</div>
            <div className="modal-subtitle">Tenant: {assign.tenant.name}</div>

            <div className="form-group">
              <label htmlFor="assign-unit-select">Choose Available Unit</label>
              <select
                id="assign-unit-select"
                className="form-control"
                value={assign.unitId}
                onChange={(e) => {
                  const unit = assign.units?.find((u) => u.id === e.target.value);
                  setAssign((prev) => ({
                    ...prev,
                    unitId: e.target.value,
                    rent: unit ? unit.monthlyRent : prev.rent,
                    deposit: unit ? unit.monthlyRent : prev.deposit,
                  }));
                }}
              >
                {assign.units === null && <option value="">Loading available rooms…</option>}
                {assign.units?.length === 0 && <option value="">No available rooms to assign</option>}
                {assign.units?.map((u) => (
                  <option key={u.id} value={u.id}>{u.unitNumber} - {u.roomType} ({peso(u.monthlyRent)}/mo)</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="assign-start-date">Lease Start Date</label>
              <input id="assign-start-date" type="date" className="form-control" value={assign.startDate}
                onChange={(e) => setAssign((prev) => ({ ...prev, startDate: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="assign-end-date">Lease End Date</label>
              <input id="assign-end-date" type="date" className="form-control" value={assign.endDate}
                onChange={(e) => setAssign((prev) => ({ ...prev, endDate: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="assign-rent">Monthly Rent (₱)</label>
              <input id="assign-rent" type="number" className="form-control" placeholder="1100" value={assign.rent}
                onChange={(e) => setAssign((prev) => ({ ...prev, rent: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="assign-deposit">Security Deposit (₱)</label>
              <input id="assign-deposit" type="number" className="form-control" placeholder="1100" value={assign.deposit}
                onChange={(e) => setAssign((prev) => ({ ...prev, deposit: e.target.value }))} />
            </div>

            <div className="modal-actions">
              <button className="btn-action btn-outline" type="button" onClick={() => setAssign(null)}>Cancel</button>
              <button className="btn-action btn-teal" type="button" onClick={submitAssign}>Save Assignment</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── Room reservations ────────────────────────────────────────── */

function ReservationsSection({ showAlert }) {
  const [filter, setFilter] = useState('pending');
  const [list, setList] = useState(null);
  const [action, setAction] = useState(null);

  const load = useCallback(async () => {
    setList(null);
    try {
      const data = await apiFetch(`/api/landlady/reservations?status=${filter}`);
      setList(data.reservations || []);
    } catch (err) {
      setList([]);
      showAlert(`Error loading reservations: ${err.message}`);
    }
  }, [filter, showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    try {
      const data = await apiFetch(`/api/landlady/reservations/${action.id}/${action.type}`, {
        method: 'PATCH',
        body: { note: action.note.trim() },
      });
      showAlert(`✓ ${data.message}`, true);
      setAction(null);
      load();
    } catch (err) {
      window.alert(err.message);
    }
  };

  const titles = {
    approve: 'Approve Reservation (Lock Unit For Lease)',
    reject: 'Reject Reservation (Unlock Unit)',
    release: 'Release Holding Fee (Unlock Unit)',
  };

  return (
    <section>
      <div className="card-box">
        <div className="card-header">
          <div>
            <div className="card-title">Room Reservation Deposits &amp; Holding Fees</div>
            <div className="card-desc">Review holding fee deposits (type = reservation). Approve to keep unit locked for lease, reject or release to free unit.</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select className="form-control" style={{ width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="released">Released</option>
            </select>
            <button className="btn-action btn-outline" type="button" onClick={load}>
              <DashIcon size={14}>{DASH_ICONS.refresh}</DashIcon>
              <span>Refresh</span>
            </button>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference No.</th><th>Tenant</th><th>Unit Requested</th><th>Amount</th>
                <th>Date Submitted</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list === null && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>Loading reservations…</td></tr>
              )}
              {list?.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>No reservations found matching this filter.</td></tr>
              )}
              {list?.map((r) => (
                <tr key={r.id}>
                  <td><code>{r.referenceNumber}</code></td>
                  <td>
                    <strong>{r.tenant?.name || 'Tenant'}</strong>
                    <br /><small style={{ color: 'var(--a-muted)' }}>{r.tenant?.email || ''}</small>
                  </td>
                  <td><strong>{r.unit?.unitNumber || 'Not linked'}</strong> <small>({r.unit?.roomType || ''})</small></td>
                  <td><strong>{peso(r.amount)}</strong></td>
                  <td>{fmtDateShort(r.createdAt)}</td>
                  <td><span className={`status-pill ${r.status}`}>{r.status}</span></td>
                  <td>
                    {r.status === 'pending' && (
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <button className="btn-action btn-green btn-sm" type="button"
                          onClick={() => setAction({ id: r.id, type: 'approve', ref: r.referenceNumber, note: '' })}>
                          <DashIcon size={13}>{DASH_ICONS.check}</DashIcon>
                          <span>Approve</span>
                        </button>
                        <button className="btn-action btn-red btn-sm" type="button"
                          onClick={() => setAction({ id: r.id, type: 'reject', ref: r.referenceNumber, note: '' })}>
                          <DashIcon size={13}>{DASH_ICONS.x}</DashIcon>
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                    {r.status === 'approved' && (
                      <button className="btn-action btn-outline btn-sm" type="button"
                        onClick={() => setAction({ id: r.id, type: 'release', ref: r.referenceNumber, note: '' })}>
                        <DashIcon size={13}>{DASH_ICONS.unlock}</DashIcon>
                        <span>Release Holding Fee</span>
                      </button>
                    )}
                    {r.status !== 'pending' && r.status !== 'approved' && (
                      <span style={{ color: 'var(--a-muted)', fontSize: 12 }}>Completed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {action && (
        <div className="modal-overlay show" onClick={(e) => e.target === e.currentTarget && setAction(null)}>
          <div className="modal-card">
            <div className="modal-title">{titles[action.type]}</div>
            <div className="modal-subtitle">Reservation Ref: {action.ref}</div>
            <div className="form-group">
              <label htmlFor="resv-action-note">Optional Note (max 300 chars)</label>
              <textarea
                id="resv-action-note"
                className="form-control"
                rows={3}
                maxLength={300}
                placeholder="Add an administrative note or remark..."
                value={action.note}
                onChange={(e) => setAction((prev) => ({ ...prev, note: e.target.value }))}
              />
            </div>
            <div className="modal-actions">
              <button className="btn-action btn-outline" type="button" onClick={() => setAction(null)}>Cancel</button>
              <button className="btn-action btn-teal" type="button" onClick={submit}>Confirm Action</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── Verified transactions ────────────────────────────────────── */

function TransactionsSection() {
  const [filters, setFilters] = useState({ type: 'all', method: 'all', month: 'all' });
  const [transactions, setTransactions] = useState(null);
  const [locked, setLocked] = useState([]);
  const [total, setTotal] = useState(0);
  const { busyKey, error: exportError, blocked, run } = useExportDownload();

  useEffect(() => {
    let cancelled = false;
    setTransactions(null);
    const query = new URLSearchParams({ ...filters, limit: 50 });
    apiFetch(`/api/landlady/transactions?${query}`)
      .then((data) => {
        if (cancelled) return;
        setTransactions(data.transactions || []);
        setTotal(data.summary?.filteredTotalAmount || 0);
        setLocked(data.depositLockRecords?.records || []);
      })
      .catch(() => {
        if (!cancelled) setTransactions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [filters]);

  // Receipts download as server-rendered PDFs.
  const downloadReceipt = (paymentId) => run(`/api/landlady/receipts/${paymentId}/pdf`, paymentId);

  const setFilter = (key) => (event) => setFilters((prev) => ({ ...prev, [key]: event.target.value }));

  const methodLabel = (method) =>
    ({ cash: 'Cash', bank: 'Bank transfer', qr: 'QR / digital', stripe: 'Stripe' }[method] || method || '—');

  const monthYear = (iso) =>
    iso ? new Date(iso).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' }) : '—';

  return (
    <section>
      <div className="card-box tx-card">
        <div className="tx-head">
          <div>
            <h2>Transactions &amp; receipts</h2>
            <p>Every verified payment, the bill it settles, and its downloadable receipt.</p>
          </div>
          <div className="tx-total">
            <span>Filtered total</span>
            <strong>{peso(total)}</strong>
          </div>
        </div>

        {exportError && <div className="tx-alert" role="alert">{exportError}</div>}

        <div className="tx-filters">
          <div className="tx-field">
            <label htmlFor="tx-type">Payment type</label>
            <select id="tx-type" value={filters.type} onChange={setFilter('type')}>
              <option value="all">All types</option>
              <option value="rent">Rent</option>
              <option value="reservation">Reservation</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="tx-field">
            <label htmlFor="tx-method">Payment method</label>
            <select id="tx-method" value={filters.method} onChange={setFilter('method')}>
              <option value="all">All methods</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank transfer</option>
              <option value="qr">QR / digital</option>
            </select>
          </div>
          <div className="tx-field">
            <label htmlFor="tx-month">Month</label>
            <select id="tx-month" value={filters.month} onChange={setFilter('month')}>
              <option value="all">All months</option>
              {MONTHS.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="tx-table-wrap">
          <table className="tx-table">
            <thead>
              <tr>
                <th>Receipt</th><th>Tenant</th><th>Bill</th><th>Type</th>
                <th>Method</th><th>Amount</th><th>Date paid</th><th aria-label="Receipt" />
              </tr>
            </thead>
            <tbody>
              {transactions === null && (
                <tr><td colSpan={8} className="tx-empty">Loading transactions…</td></tr>
              )}
              {transactions?.length === 0 && (
                <tr><td colSpan={8} className="tx-empty">No verified transactions match the selected filters.</td></tr>
              )}
              {transactions?.map((t) => {
                const bill = t.billing;
                const settled = bill && bill.remainingBalance === 0;
                return (
                  <tr key={t.id}>
                    <td className="tx-ref">{t.referenceNumber}</td>
                    <td>
                      <span className="tx-cell-main">{t.tenant?.name || 'Tenant'}</span>
                      <span className="tx-cell-sub">Unit {t.unit?.unitNumber || 'N/A'}</span>
                    </td>
                    <td>
                      <span className="tx-cell-main">{bill ? monthYear(bill.billingMonth) : 'No bill'}</span>
                      {bill && (
                        <span className="tx-cell-sub">
                          {bill.totalDue != null
                            ? `${peso(bill.totalDue)} bill · ${settled ? 'settled' : `${peso(bill.remainingBalance)} remaining`}`
                            : `Due ${fmtDateShort(bill.dueDate)}`}
                        </span>
                      )}
                    </td>
                    <td><span className="tx-tag">{t.type}</span></td>
                    <td className="tx-method">{methodLabel(t.method)}</td>
                    <td className="tx-amount">{peso(t.amount)}</td>
                    <td className="tx-date">{fmtDateShort(t.date)}</td>
                    <td className="tx-actions">
                      <button
                        className="tx-btn"
                        type="button"
                        onClick={() => downloadReceipt(t.id)}
                        disabled={blocked || Boolean(busyKey)}
                        title="Download the PDF receipt"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        {busyKey === t.id ? 'Preparing…' : 'Receipt'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-box tx-card">
        <div className="tx-head">
          <div>
            <h2>Locked units</h2>
            <p>Units currently held by approved reservation deposits.</p>
          </div>
        </div>
        <div className="tx-table-wrap">
          <table className="tx-table">
            <thead>
              <tr>
                <th>Unit</th><th>Reserved by</th><th>Deposit</th><th>Status</th><th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {locked.length === 0 && (
                <tr><td colSpan={5} className="tx-empty">No units are currently locked by reservation deposits.</td></tr>
              )}
              {locked.map((u, i) => (
                <tr key={i}>
                  <td>
                    <span className="tx-cell-main">Unit {u.unitNumber}</span>
                    <span className="tx-cell-sub">{u.roomType || 'Standard'}</span>
                  </td>
                  <td className="tx-cell-main">{u.reservedBy}</td>
                  <td className="tx-amount">{peso(u.depositAmount)}</td>
                  <td>
                    <span className="tx-tag is-locked">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="3" y="11" width="18" height="11" rx="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      Locked
                    </span>
                  </td>
                  <td className="tx-ref">{u.referenceNumber || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ── Record manual payment ────────────────────────────────────── */

function ManualPaymentSection({ showAlert, onRecorded }) {
  const [tenants, setTenants] = useState([]);
  const [form, setForm] = useState({ tenantId: '', billingId: '', amount: '', method: 'cash', referenceNumber: '', dateReceived: todayInput() });
  const [bills, setBills] = useState(null);
  const [busy, setBusy] = useState(false);

  const selectedTenant = tenants.find((t) => t.id === form.tenantId) || null;
  const selectedBill = bills?.find((b) => b._id === form.billingId) || null;
  const remaining = selectedBill ? Number(selectedBill.remainingBalance) : null;
  const amountReceived = Number(form.amount) || 0;
  const overpaid = remaining != null && amountReceived > remaining;
  const canSubmit = Boolean(form.tenantId && form.billingId && amountReceived > 0) && !overpaid;
  const initials = (selectedTenant?.name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  useEffect(() => {
    apiFetch('/api/landlady/tenants')
      .then((data) => setTenants(data.tenants || []))
      .catch(() => setTenants([]));
  }, []);

  const pickTenant = async (tenantId) => {
    setForm((prev) => ({ ...prev, tenantId, billingId: '', amount: '' }));
    setBills(null);
    if (!tenantId) return;
    try {
      const data = await apiFetch(`/api/landlady/manual-payments/unpaid-bills/${tenantId}`);
      setBills(data.bills || []);
    } catch {
      setBills([]);
    }
  };

  const pickBill = (billingId) => {
    const bill = bills?.find((b) => b._id === billingId);
    setForm((prev) => ({
      ...prev,
      billingId,
      amount: bill ? Number(bill.remainingBalance).toFixed(2) : '',
    }));
  };

  const reset = () =>
    setForm({ tenantId: '', billingId: '', amount: '', method: 'cash', referenceNumber: '', dateReceived: todayInput() });

  const clearAll = () => {
    reset();
    setBills(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.tenantId || !form.billingId) {
      showAlert('Please select a tenant and an unpaid bill.');
      return;
    }
    setBusy(true);
    try {
      const data = await apiFetch('/api/landlady/manual-payments', {
        method: 'POST',
        body: {
          tenantId: form.tenantId,
          billingId: form.billingId,
          amount: parseFloat(form.amount),
          method: form.method,
          referenceNumber: form.referenceNumber.trim(),
          dateReceived: form.dateReceived,
        },
      });
      showAlert(data.message, true);
      reset();
      setBills(null);
      setTimeout(onRecorded, 1200);
    } catch (err) {
      showAlert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const billLabel = (b) => {
    const month = b?.billingMonth
      ? new Date(b.billingMonth).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })
      : 'Current bill';
    return `${month} — ${peso(b.remainingBalance)} remaining`;
  };

  return (
    <section>
      <form className="card-box mp-card" onSubmit={submit}>
        <div className="mp-head">
          <div>
            <h2>Record manual payment</h2>
            <p>Log a cash or bank transfer payment. The bill is marked paid automatically, and overpayment is blocked.</p>
          </div>
        </div>

        <div className="mp-body">
          <div className="mp-fields">
            <div className="mp-grid">
              <div className="mp-field">
                <label className="mp-label" htmlFor="mp-tenant-select">Tenant</label>
                <select id="mp-tenant-select" required value={form.tenantId} onChange={(e) => pickTenant(e.target.value)}>
                  <option value="">Select a tenant</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name || 'Tenant'}</option>
                  ))}
                </select>
              </div>

              <div className="mp-field">
                <label className="mp-label" htmlFor="mp-bill-select">Unpaid bill</label>
                <select
                  id="mp-bill-select"
                  required
                  value={form.billingId}
                  disabled={!form.tenantId || bills === null}
                  onChange={(e) => pickBill(e.target.value)}
                >
                  {bills === null && <option value="">{form.tenantId ? 'Loading unpaid bills…' : 'Select a tenant first'}</option>}
                  {bills?.length === 0 && <option value="">No unpaid bills</option>}
                  {bills && bills.length > 0 && (
                    <>
                      <option value="">Choose a bill</option>
                      {bills.map((b) => (
                        <option key={b._id} value={b._id}>{billLabel(b)}</option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div className="mp-field">
                <label className="mp-label" htmlFor="mp-amount">Amount received</label>
                <div className="mp-money">
                  <span aria-hidden="true">₱</span>
                  <input
                    id="mp-amount"
                    type="number"
                    step="0.01"
                    min="1"
                    max={remaining ?? undefined}
                    placeholder="0.00"
                    required
                    value={form.amount}
                    onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                  />
                </div>
              </div>

              <div className="mp-field">
                <label className="mp-label" htmlFor="mp-date">Date received</label>
                <input
                  id="mp-date"
                  type="date"
                  required
                  value={form.dateReceived}
                  onChange={(e) => setForm((prev) => ({ ...prev, dateReceived: e.target.value }))}
                />
              </div>

              <div className="mp-field">
                <span className="mp-label" id="mp-method-label">Payment method</span>
                <div className="mp-seg" role="radiogroup" aria-labelledby="mp-method-label">
                  {[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank transfer' }].map((option) => (
                    <label className={`mp-seg-opt${form.method === option.value ? ' is-active' : ''}`} key={option.value}>
                      <input
                        type="radio"
                        name="mp-method"
                        value={option.value}
                        checked={form.method === option.value}
                        onChange={() => setForm((prev) => ({ ...prev, method: option.value }))}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="mp-field">
                <label className="mp-label" htmlFor="mp-reference">
                  Reference number
                  <em className={`mp-tag${form.method === 'bank' ? ' is-required' : ''}`}>
                    {form.method === 'bank' ? 'Required' : 'Optional'}
                  </em>
                </label>
                <input
                  id="mp-reference"
                  type="text"
                  placeholder={form.method === 'bank' ? 'e.g. BDO-982348123' : 'Auto-generated if blank'}
                  required={form.method === 'bank'}
                  value={form.referenceNumber}
                  onChange={(e) => setForm((prev) => ({ ...prev, referenceNumber: e.target.value }))}
                />
              </div>
            </div>

            <p className="mp-hint">
              {form.method === 'bank'
                ? 'Use the reference printed on the deposit slip — required for bank transfers.'
                : 'Cash payments without a reference get one generated automatically.'}
            </p>
          </div>

          <aside className="mp-summary">
            <span className="mp-summary-title">Payment summary</span>

            <div className="mp-summary-details">
              <div className="mp-payer">
                <span className="mp-avatar" aria-hidden="true">{initials || '—'}</span>
                <span className="mp-payer-text">
                  <strong>{selectedTenant?.name || 'No tenant selected'}</strong>
                  <small>{selectedTenant?.email || 'Choose a tenant to start'}</small>
                </span>
              </div>

              <div className="mp-amount">
                <span>Amount received</span>
                <strong>{peso(amountReceived)}</strong>
              </div>

              <p className={`mp-after${overpaid ? ' is-warning' : ''}`}>
                {overpaid
                  ? 'This is more than the remaining balance, which is not allowed.'
                  : remaining == null
                    ? 'Pick a bill to see how this payment applies.'
                    : amountReceived === 0
                      ? 'Enter the amount handed over.'
                      : remaining - amountReceived === 0
                        ? 'This payment settles the bill in full.'
                        : `Balance after payment: ${peso(remaining - amountReceived)}`}
              </p>
            </div>

            <div className="mp-summary-actions">
              <button type="submit" className="mp-btn mp-btn-primary" disabled={busy || !canSubmit}>
                {busy ? 'Recording…' : 'Record payment'}
              </button>
              <button type="button" className="mp-btn mp-btn-ghost" onClick={clearAll} disabled={busy}>
                Clear form
              </button>
              <p className="mp-foot">The receipt is filed under Transactions.</p>
            </div>
          </aside>
        </div>
      </form>
    </section>
  );
}
