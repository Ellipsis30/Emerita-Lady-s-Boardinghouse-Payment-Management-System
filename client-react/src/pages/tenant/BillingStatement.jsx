import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate, peso } from '../../lib/format.js';

const badgeClass = (status) => {
  const s = (status || '').toLowerCase();
  if (s.includes('paid')) return 'paid';
  if (s.includes('overdue')) return 'overdue';
  if (s.includes('pending')) return 'approaching';
  return 'unpaid';
};

export default function BillingStatement() {
  const showToast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/tenant/statement')
      .then((statement) => {
        if (!cancelled) setData(statement);
      })
      .catch((err) => {
        if (!cancelled) setError(err.status === 404 ? 'No billing statement yet.' : 'Could not load your billing statement.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const syncCalendar = async () => {
    setSyncing(true);
    try {
      const result = await apiFetch('/api/tenant/billing/google-sync-url');
      if (result.googleCalendarUrl) {
        window.open(result.googleCalendarUrl, '_blank', 'noopener,noreferrer');
        showToast('Google Calendar opened in a new tab!');
      }
    } catch (err) {
      showToast(err.message || 'Could not sync with Google Calendar.');
    } finally {
      setSyncing(false);
    }
  };

  const rent = data?.lines?.rent ?? 1800;
  const applianceFees = data?.lines?.applianceFees || [];
  const penalty = data?.lines?.penalty;
  const utilities = data?.lines?.utilities || [];

  return (
    <div className="page-card" style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>Current Billing Statement</h1>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
            Itemized statement including rent, appliances, utilities, and dynamic late penalties
          </p>
        </div>
        <div className="stmt-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-outline" onClick={() => window.print()}>
            🖨️ Print / Download
          </button>
          <Link to="/pay-now" className="btn-primary">💳 Pay Now →</Link>
        </div>
      </div>

      <div className="stmt-header-card">
        <div className="stmt-header-grid">
          <div>
            <div className="stmt-meta-label">Tenant Name</div>
            <div className="stmt-meta-val">{data ? data.tenantName || 'Tenant' : '—'}</div>
          </div>
          <div>
            <div className="stmt-meta-label">Room / Unit</div>
            <div className="stmt-meta-val">{data ? data.roomUnit || 'Not assigned' : '—'}</div>
          </div>
          <div>
            <div className="stmt-meta-label">Billing Period</div>
            <div className="stmt-meta-val">
              {data ? (data.billingMonth ? new Date(data.billingMonth).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : 'Current Cycle') : '—'}
            </div>
          </div>
          <div>
            <div className="stmt-meta-label">Due Date</div>
            <div className="stmt-meta-val">{data?.dueDate ? fmtDate(data.dueDate) : '—'}</div>
          </div>
          <div>
            <div className="stmt-meta-label">Billing Status</div>
            <div>
              {data ? (
                <span className={`badge ${badgeClass(data.status)}`}>{data.status || 'Unpaid'}</span>
              ) : (
                <span className="badge unpaid">Loading…</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <table className="stmt-table" aria-label="Itemized billing breakdown">
        <thead>
          <tr>
            <th style={{ width: '55%' }}>Description</th>
            <th style={{ width: '20%', textAlign: 'center' }}>Category</th>
            <th style={{ width: '25%', textAlign: 'right' }}>Amount (PHP)</th>
          </tr>
        </thead>
        <tbody>
          {!data && (
            <tr>
              <td colSpan={3} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>
                {error || 'Loading itemized statement…'}
              </td>
            </tr>
          )}

          {data && (
            <>
              <tr>
                <td>
                  <strong>Monthly Room Rent</strong>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Standard monthly accommodation charge</div>
                </td>
                <td style={{ textAlign: 'center' }}><span className="badge paid" style={{ fontSize: 10 }}>Rent</span></td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{peso(rent)}</td>
              </tr>

              {applianceFees.length > 0 ? (
                applianceFees.map((a, i) => (
                  <tr key={`appliance-${i}`}>
                    <td>
                      <span>{a.name}</span>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>Approved tenant appliance charge</div>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="badge" style={{ background: '#f3e8ff', color: '#7e22ce', fontSize: 10 }}>Appliance</span>
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{peso(a.amount)}</td>
                  </tr>
                ))
              ) : (
                <tr style={{ color: 'var(--muted)', fontStyle: 'italic' }}>
                  <td>Additional Appliance Fees</td>
                  <td style={{ textAlign: 'center' }}>—</td>
                  <td style={{ textAlign: 'right' }}>None</td>
                </tr>
              )}

              {penalty && penalty.amount > 0 ? (
                <tr style={{ background: '#fef2f2' }}>
                  <td>
                    <strong style={{ color: 'var(--red-txt)' }}>Late Payment Penalty</strong>
                    <div style={{ fontSize: 11, color: 'var(--red-txt)' }}>
                      {penalty.reason || `${penalty.daysLate} days past grace period`}
                    </div>
                  </td>
                  <td style={{ textAlign: 'center' }}><span className="badge overdue" style={{ fontSize: 10 }}>Penalty</span></td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--red-txt)' }}>{peso(penalty.amount)}</td>
                </tr>
              ) : (
                <tr style={{ color: 'var(--muted)', fontStyle: 'italic' }}>
                  <td>Late Payment Penalty</td>
                  <td style={{ textAlign: 'center' }}>—</td>
                  <td style={{ textAlign: 'right' }}>None (₱0.00)</td>
                </tr>
              )}

              {utilities.map((u, i) => (
                <tr key={`utility-${i}`}>
                  <td>
                    <span>{u.label}</span>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>Monthly shared utility</div>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: 10 }}>Utility</span>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{peso(u.amount)}</td>
                </tr>
              ))}
            </>
          )}
        </tbody>
      </table>

      <div className="stmt-total-card">
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total Amount Due</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Sum of monthly rent, appliance fees, utilities &amp; penalties</div>
        </div>
        <div className="stmt-total-amount">{peso(data?.totalDue || 0)}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--muted)', gap: 12, flexWrap: 'wrap' }}>
        <span>ℹ️ Rent amounts, appliance fees, and penalties are verified and configured server-side.</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-outline"
            onClick={syncCalendar}
            disabled={syncing}
            title="Add to Google Calendar"
          >
            {syncing ? 'Opening Calendar...' : '📅 Add to Google Calendar'}
          </button>
          <Link to="/pay-now" className="btn-primary">💳 Pay Now</Link>
        </div>
      </div>
    </div>
  );
}
