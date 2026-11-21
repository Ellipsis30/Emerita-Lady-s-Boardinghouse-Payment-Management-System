import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import useExportDownload from '../../lib/useExportDownload.js';
import { fmtDateShort, peso } from '../../lib/format.js';
import '../../styles/admin/dashboard.css';

const TABS = [
  { key: 'calendar', label: 'Rent Calendar', icon: '📅' },
  { key: 'reminders', label: 'Payment Reminders', icon: '✉️', badge: 'unpaid' },
  { key: 'records', label: 'Tenant Records', icon: '👥' },
  { key: 'reservations', label: 'Room Reservations', icon: '🏷️', badge: 'resv' },
  { key: 'transactions', label: 'Transactions', icon: '💳' },
  { key: 'manual-payment', label: 'Record Payment', icon: '💵' },
];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const dateKey = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

const todayInput = () => new Date().toISOString().split('T')[0];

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
            <span className="nav-icon">{item.icon}</span> {item.label}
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
      showAlert(data.mode === 'pending_credentials' ? `ℹ️ ${data.message}` : data.message, data.mode !== 'pending_credentials');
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
        showAlert(`ℹ️ ${data.message}`);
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
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#eff6ff', color: '#3730a3', border: '1px solid #c7d2fe', fontWeight: 600 }}
            title="Push all tenant due dates for this month directly to the registered Google Calendar"
          >
            {syncingAll ? '⏳ Syncing with Google API...' : '🔄 Sync All to Calendar'}
          </button>
          <button type="button" className="btn-action btn-outline" onClick={() => setShowEmbed((open) => !open)}>
            {showEmbed ? '✖ Hide Google Calendar View' : '📅 View Calendar'}
          </button>
        </div>
      </div>

      {showEmbed && (
        <div style={{ marginBottom: 20 }}>
          <div className="card-box" style={{ marginBottom: 0, border: '1px solid #c7d2fe', background: '#f8fafc' }}>
            <div className="card-header" style={{ borderBottom: 'none', paddingBottom: 12 }}>
              <div>
                <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>📅 Google Calendar — Live Sync</span>
                  <span
                    className="status-pill"
                    style={{
                      background: gcal.enabled ? '#eaf7f0' : '#fff1f1',
                      color: gcal.enabled ? 'var(--a-green)' : 'var(--a-red)',
                      fontSize: 11,
                    }}
                  >
                    {gcal.enabled ? 'Active (External API)' : 'Kill Switch Active (Disabled)'}
                  </span>
                </div>
                <div className="card-desc">
                  Events are pushed directly to the registered Calendar ID via Service Account. Controlled via Technical Settings Kill Switch.
                </div>
                {gcal.enabled && (
                  <div style={{ marginTop: 6, fontSize: 12, color: 'var(--a-muted)', fontFamily: 'monospace', background: '#f1f5f9', padding: '3px 8px', borderRadius: 4, width: 'fit-content' }}>
                    {gcal.id || '(Calendar ID not configured)'}
                  </div>
                )}
              </div>
              {gcal.enabled && (
                <div>
                  <a href={openUrl} target="_blank" rel="noopener noreferrer" className="btn-action btn-outline" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    ↗ Open in Google Calendar
                  </a>
                </div>
              )}
            </div>

            {gcal.enabled ? (
              <div style={{ borderRadius: 6, overflow: 'hidden', border: '1px solid var(--a-line)' }}>
                <iframe src={embedUrl} title="Google Calendar" style={{ border: 0, width: '100%', height: 500 }} frameBorder="0" scrolling="no" />
              </div>
            ) : (
              <div style={{ padding: '32px 20px', textAlign: 'center', background: '#fff1f1', border: '1px solid #f5c2c7', borderRadius: 6, color: '#8d1e28' }}>
                <div style={{ fontSize: 22, marginBottom: 8 }}>⚠️ Google Calendar External API Disabled</div>
                <p style={{ fontSize: 13, maxWidth: 550, margin: '0 auto 14px' }}>
                  The Google Calendar service and synchronization endpoints have been suspended by the administrator technical kill switch.
                </p>
                <Link to="/admin/technical-settings" className="btn-action btn-teal" style={{ textDecoration: 'none', display: 'inline-block' }}>
                  Go to Technical Settings to Re-enable
                </Link>
              </div>
            )}
          </div>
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
                    className="btn-action btn-outline"
                    type="button"
                    style={
                      syncedBill === item.billingId
                        ? { fontSize: 11, padding: '4px 8px', background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0' }
                        : { fontSize: 11, padding: '4px 8px' }
                    }
                    onClick={() => syncOne(item.billingId)}
                    title="Sync this bill directly to Google Calendar"
                  >
                    {syncedBill === item.billingId ? '✅ Synced' : '🔄 Sync'}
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
            <button className="btn-action btn-outline" type="button" onClick={load}>🔄 Refresh</button>
            <button className="btn-action btn-teal" type="button" onClick={sendAll} disabled={sendingAll}>
              {sendingAll ? 'Sending…' : '📢 Send Reminder to All'}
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
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>🎉 All tenants are up to date! No unpaid bills.</td></tr>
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
                      ? <span style={{ color: 'var(--a-green)', fontWeight: 600 }}>✓ Ready</span>
                      : <span style={{ color: 'var(--a-muted)' }}>Cooldown ({cooldown}h)</span>}
                  </td>
                  <td>
                    <button className="btn-action btn-teal" type="button" disabled={!t.canRemind} onClick={() => sendOne(t)}>
                      ✉️ Send Reminder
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
          <button className="btn-action btn-outline" type="button" onClick={load}>🔄 Refresh List</button>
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
                    <button className="btn-action btn-outline" type="button" onClick={() => openDetails(t)}>👁️ View History</button>{' '}
                    <button className="btn-action btn-teal" type="button" onClick={() => openAssign(t)}>🚪 Assign Unit</button>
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

            <div style={{ background: '#f8faf9', border: '1px solid var(--a-line)', borderRadius: 6, padding: 12, marginBottom: 16, fontSize: 13 }}>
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
            <button className="btn-action btn-outline" type="button" onClick={load}>🔄 Refresh</button>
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
                      <>
                        <button className="btn-action btn-green" type="button"
                          onClick={() => setAction({ id: r.id, type: 'approve', ref: r.referenceNumber, note: '' })}>✓ Approve</button>{' '}
                        <button className="btn-action btn-red" type="button"
                          onClick={() => setAction({ id: r.id, type: 'reject', ref: r.referenceNumber, note: '' })}>✕ Reject</button>
                      </>
                    )}
                    {r.status === 'approved' && (
                      <button className="btn-action btn-outline" type="button"
                        onClick={() => setAction({ id: r.id, type: 'release', ref: r.referenceNumber, note: '' })}>🔓 Release Holding Fee</button>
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

  return (
    <section>
      <div className="card-box">
        <div className="card-header">
          <div>
            <div className="card-title">Verified Transactions &amp; Receipts</div>
            <div className="card-desc">Overview of all verified payments with filters, total aggregations, and PDF receipts.</div>
          </div>
        </div>

        {exportError && <div className="alert" role="alert">{exportError}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 16, background: '#f8fafc', padding: 12, borderRadius: 6, border: '1px solid var(--a-line)' }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 650, color: 'var(--a-muted)', display: 'block', marginBottom: 4 }}>Payment Type</label>
            <select className="form-control" style={{ padding: '6px 8px', fontSize: 12 }} value={filters.type} onChange={setFilter('type')}>
              <option value="all">All Types</option>
              <option value="rent">Rent</option>
              <option value="reservation">Reservation</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 650, color: 'var(--a-muted)', display: 'block', marginBottom: 4 }}>Payment Method</label>
            <select className="form-control" style={{ padding: '6px 8px', fontSize: 12 }} value={filters.method} onChange={setFilter('method')}>
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="qr">QR / Digital</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 650, color: 'var(--a-muted)', display: 'block', marginBottom: 4 }}>Month Filter</label>
            <select className="form-control" style={{ padding: '6px 8px', fontSize: 12 }} value={filters.month} onChange={setFilter('month')}>
              <option value="all">All Months</option>
              {MONTHS.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 650, color: 'var(--a-muted)', display: 'block', marginBottom: 4 }}>Total Filtered Sum</label>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--a-teal)', padding: '6px 0' }}>{peso(total)}</div>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Receipt / Ref No.</th><th>Tenant Name</th><th>Unit</th><th>Payment Type</th>
                <th>Method</th><th>Amount</th><th>Date Paid</th><th>Official Receipt</th>
              </tr>
            </thead>
            <tbody>
              {transactions === null && (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>Loading transactions…</td></tr>
              )}
              {transactions?.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 24 }}>No verified transactions match the selected filter.</td></tr>
              )}
              {transactions?.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.referenceNumber}</strong></td>
                  <td><strong>{t.tenant?.name || 'Tenant'}</strong></td>
                  <td>Unit {t.unit?.unitNumber || 'N/A'}</td>
                  <td><span className="status-pill" style={{ background: '#e0f2fe', color: '#0369a1', textTransform: 'capitalize' }}>{t.type}</span></td>
                  <td><span className="status-pill" style={{ background: '#f3f4f6', color: '#374151', textTransform: 'uppercase' }}>{t.method}</span></td>
                  <td><strong style={{ color: 'var(--a-teal)' }}>{peso(t.amount)}</strong></td>
                  <td>{fmtDateShort(t.date)}</td>
                  <td>
                    <button
                      className="btn-action btn-outline"
                      type="button"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                      onClick={() => downloadReceipt(t.id)}
                      disabled={blocked || Boolean(busyKey)}
                    >
                      {busyKey === t.id ? 'Generating…' : '📄 Download Receipt'}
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
            <div className="card-title">Locked Units Overview (Reservation Deposits)</div>
            <div className="card-desc">Units currently locked by approved incoming tenant reservation deposits.</div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Unit Number</th><th>Room Type</th><th>Reserved By</th>
                <th>Deposit Amount</th><th>Lock Status</th><th>Reference No.</th>
              </tr>
            </thead>
            <tbody>
              {locked.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--a-muted)', padding: 20 }}>No units are currently locked by reservation deposits.</td></tr>
              )}
              {locked.map((u, i) => (
                <tr key={i}>
                  <td><strong>Unit {u.unitNumber}</strong></td>
                  <td>{u.roomType || 'Standard'}</td>
                  <td><strong>{u.reservedBy}</strong></td>
                  <td><strong>{peso(u.depositAmount)}</strong></td>
                  <td><span className="status-pill" style={{ background: '#fee2e2', color: '#991b1b' }}>🔒 Locked</span></td>
                  <td><code>{u.referenceNumber || 'N/A'}</code></td>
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
  const [remaining, setRemaining] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch('/api/landlady/tenants')
      .then((data) => setTenants(data.tenants || []))
      .catch(() => setTenants([]));
  }, []);

  const pickTenant = async (tenantId) => {
    setForm((prev) => ({ ...prev, tenantId, billingId: '', amount: '' }));
    setRemaining(null);
    if (!tenantId) {
      setBills(null);
      return;
    }
    setBills(null);
    try {
      const data = await apiFetch(`/api/landlady/manual-payments/unpaid-bills/${tenantId}`);
      setBills(data.bills || []);
    } catch {
      setBills([]);
    }
  };

  const pickBill = (billingId) => {
    const bill = bills?.find((b) => b._id === billingId);
    setRemaining(bill ? Number(bill.remainingBalance) : null);
    setForm((prev) => ({
      ...prev,
      billingId,
      amount: bill ? Number(bill.remainingBalance).toFixed(2) : '',
    }));
  };

  const reset = () =>
    setForm({ tenantId: '', billingId: '', amount: '', method: 'cash', referenceNumber: '', dateReceived: todayInput() });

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
      setRemaining(null);
      setTimeout(onRecorded, 1200);
    } catch (err) {
      showAlert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const billLabel = (b) =>
    `${b.billingMonth ? new Date(b.billingMonth).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : 'Current'} - Remaining: ₱${Number(b.remainingBalance).toFixed(2)} (Total: ₱${Number(b.totalDue).toFixed(2)})`;

  return (
    <section>
      <div className="card-box" style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="card-header">
          <div>
            <div className="card-title">Record Manual Tenant Payment</div>
            <div className="card-desc">Manually log cash or direct bank transfer payments received from tenants. Marks bills paid automatically and blocks overpayment.</div>
          </div>
        </div>

        <form onSubmit={submit} style={{ marginTop: 10 }}>
          <div className="form-group">
            <label htmlFor="mp-tenant-select">Select Tenant *</label>
            <select id="mp-tenant-select" className="form-control" required value={form.tenantId} onChange={(e) => pickTenant(e.target.value)}>
              <option value="">-- Choose Tenant --</option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>{t.name || 'Tenant'} ({t.email})</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="mp-bill-select">Select Unpaid Bill *</label>
            <select id="mp-bill-select" className="form-control" required value={form.billingId} onChange={(e) => pickBill(e.target.value)}>
              {bills === null && <option value="">{form.tenantId ? 'Loading unpaid bills…' : '-- Select a tenant first --'}</option>}
              {bills?.length === 0 && <option value="">🎉 No unpaid bills found for this tenant</option>}
              {bills && bills.length > 0 && (
                <>
                  <option value="">-- Choose Bill to Cover --</option>
                  {bills.map((b) => (
                    <option key={b._id} value={b._id}>{billLabel(b)}</option>
                  ))}
                </>
              )}
            </select>
            <div style={{ fontSize: 12, color: 'var(--a-muted)', marginTop: 4 }}>
              {bills?.length === 0
                ? 'This tenant has no outstanding dues.'
                : remaining != null
                  ? `Remaining balance: ₱${remaining.toFixed(2)}. Overpayment is strictly blocked.`
                  : ''}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div className="form-group">
              <label htmlFor="mp-amount">Amount Received (₱) *</label>
              <input
                id="mp-amount"
                type="number"
                className="form-control"
                step="0.01"
                min="1"
                max={remaining ?? undefined}
                placeholder="e.g. 1100.00"
                required
                value={form.amount}
                onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label htmlFor="mp-method">Payment Method *</label>
              <select id="mp-method" className="form-control" required value={form.method}
                onChange={(e) => setForm((prev) => ({ ...prev, method: e.target.value }))}>
                <option value="cash">Cash</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="mp-reference">
              Bank Reference Number{' '}
              <span style={{ color: form.method === 'bank' ? 'var(--a-red)' : 'var(--a-muted)', fontWeight: 'normal' }}>
                {form.method === 'bank' ? '(Required for Bank Transfers)' : '(Optional for Cash - auto-generated if blank)'}
              </span>
            </label>
            <input
              id="mp-reference"
              type="text"
              className="form-control"
              placeholder="e.g. BDO-982348123"
              required={form.method === 'bank'}
              value={form.referenceNumber}
              onChange={(e) => setForm((prev) => ({ ...prev, referenceNumber: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label htmlFor="mp-date">Date Received *</label>
            <input id="mp-date" type="date" className="form-control" required value={form.dateReceived}
              onChange={(e) => setForm((prev) => ({ ...prev, dateReceived: e.target.value }))} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
            <button type="button" className="btn-action btn-outline" onClick={() => { reset(); setBills(null); setRemaining(null); }}>
              Clear
            </button>
            <button type="submit" className="btn-action btn-teal" style={{ padding: '10px 20px', fontSize: 13 }} disabled={busy}>
              {busy ? 'Recording...' : '💾 Record & Approve Payment'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
