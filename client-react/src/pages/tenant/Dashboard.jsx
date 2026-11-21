import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate, peso } from '../../lib/format.js';
import '../../styles/tenant/dashboard.css';

const shortDate = (iso) => {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
    : '—';
};

export default function Dashboard() {
  const { tenantUser } = useAuth();
  const [cutoff, setCutoff] = useState(null);
  const [due, setDue] = useState(null);
  const [lease, setLease] = useState(null);
  const [receipts, setReceipts] = useState(null);
  const [qr, setQr] = useState(null);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('dismissed_due_alert') === 'true');
  const showToast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    let cancelled = false;

    apiFetch('/api/tenant/cutoff')
      .then((data) => {
        if (cancelled) return;
        if (!data || !data.show) {
          setCutoff(null);
          return;
        }
        setCutoff(data);
        localStorage.setItem('tenant_cutoff_notice', JSON.stringify(data));
      })
      .catch(() => {
        if (!cancelled) setCutoff(null);
      });

    apiFetch('/api/tenant/alerts/due-date')
      .then((data) => {
        if (cancelled || !data) return;
        setDue(data);
        if (data.isPaid) localStorage.removeItem('tenant_cutoff_notice');
      })
      .catch(() => {});

    apiFetch('/api/tenant/lease')
      .then((data) => !cancelled && setLease(data || null))
      .catch(() => !cancelled && setLease(null));

    apiFetch('/api/tenant/receipts/recent')
      .then((data) => !cancelled && setReceipts(data?.receipts || []))
      .catch(() => !cancelled && setReceipts([]));

    apiFetch('/api/tenant/payment/qr/landlady-settings')
      .then((data) => !cancelled && setQr(data?.settings || null))
      .catch(() => !cancelled && setQr(null));

    return () => {
      cancelled = true;
    };
  }, []);

  // Stripe / payment return: toast, then strip the query string.
  useEffect(() => {
    if (searchParams.get('payment') !== 'success') return;
    const ref = searchParams.get('ref') || '';
    showToast(`✓ Payment completed and verified successfully!${ref ? ` (${ref})` : ''}`, 5000);
    navigate('/dashboard', { replace: true });
  }, [searchParams, showToast, navigate]);

  const cutoffActive = Boolean(cutoff?.show);
  const alertVisible = Boolean(due?.show && !due?.isPaid && !dismissed);

  const isOverdue = due?.urgency === 'overdue' || (due?.daysLeft != null && due.daysLeft < 0);
  const isCritical = due?.urgency === 'critical' || due?.daysLeft === 0;
  const urgencyClass = isOverdue
    ? 'overdue'
    : isCritical
      ? 'critical'
      : due?.daysLeft != null && due.daysLeft <= 3
        ? 'approaching'
        : 'upcoming';

  // Tenant ID shown on the card is derived from the account id.
  // shortcut: derived display id, add a real tenant number when the office needs one.
  const tenantId = tenantUser?.id ? `T-${String(tenantUser.id).slice(-6).toUpperCase()}` : '—';
  const displayName = tenantUser?.name || 'Tenant';

  const paid = Boolean(due?.isPaid);
  const source = due?.show && !due?.isPaid
    ? due
    : cutoffActive
      ? cutoff
      : due && !due.isPaid && due.dueDate
        ? due
        : null;
  let daysText = '—';
  let daysNote = 'No bill on file';
  let daysClass = '';
  let amountText = '—';
  let dueDateText = '—';

  if (paid) {
    daysText = 'Paid';
    daysNote = 'Nothing due right now';
    daysClass = 'green';
    amountText = '₱0.00';
    dueDateText = due?.dueDate ? fmtDate(due.dueDate) : '—';
  } else if (source) {
    const left = source.daysLeft;
    if (left != null) {
      daysText = String(Math.abs(left));
      daysNote = left < 0 ? 'days overdue' : left === 0 ? 'due today' : 'days before due';
      daysClass = left < 0 || left <= 1 ? 'red' : left <= 3 ? 'indigo' : 'green';
    } else {
      daysNote = source.amountDue > 0 ? 'Waiting for a due date' : 'Nothing due right now';
    }
    amountText = source.amountDue != null ? peso(source.amountDue) : '—';
    dueDateText = source.dueDate ? fmtDate(source.dueDate) : source.cutOffDate ? fmtDate(source.cutOffDate) : '—';
  }

  const dismissAlert = () => {
    sessionStorage.setItem('dismissed_due_alert', 'true');
    setDismissed(true);
  };

  const gcashQr = qr?.gcashQrUrl ? qr.gcashQrUrl : qr?.mayaQrUrl ? qr.mayaQrUrl : '';
  const gcashAccount = qr?.gcashAccountName || 'Emerita M.';
  const gcashNumber = qr?.gcashAccountNumber || '';

  // Next Payment Due card: same payload as the reminder banners.
  const nextStatus = due?.status || 'none';
  const nextStatusLabel =
    { upcoming: 'Upcoming', 'due-today': 'Due Today', overdue: 'Overdue', paid: 'Paid' }[nextStatus] || 'Upcoming';
  const nextDueDate = nextStatus === 'paid' || !due?.dueDate ? '—' : fmtDate(due.dueDate);
  const nextAmount = due?.amountDue != null ? peso(due.amountDue) : '—';
  const nextDays = due?.daysLeft == null ? '—' : String(Math.abs(due.daysLeft));
  const nextDaysNote =
    due?.daysLeft == null
      ? ''
      : due.daysLeft < 0
        ? 'day(s) overdue'
        : due.daysLeft === 0
          ? 'due today'
          : 'day(s) left';
  const nextNote =
    nextStatus === 'paid'
      ? 'Nothing due right now'
      : nextStatus === 'overdue'
        ? 'Please settle this bill'
        : 'Monthly rent';

  return (
    <div className="tenant-dashboard">
      {cutoffActive && (
        <div className="cutoff-banner" role="alert">
          <span className="alert-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </span>
          <div className="alert-body">
            <div className="alert-title">Service cut-off notice</div>
            <div className="alert-sub">
              {cutoff.cutOffDate
                ? `Cut-off on ${fmtDate(cutoff.cutOffDate)} · ${cutoff.daysLeft < 0 ? `${Math.abs(cutoff.daysLeft)} day(s) past cut-off` : `${cutoff.daysLeft} day(s) left`}`
                : cutoff.message || 'Your bill remains unpaid. Please pay to avoid service cut-off.'}
            </div>
          </div>
          <div className="alert-side">
            {cutoff.amountDue != null && <span className="alert-amount">{peso(cutoff.amountDue)}</span>}
            <Link to="/billing-statement" className="alert-link">View bill</Link>
          </div>
        </div>
      )}

      {alertVisible && (
        <div className={`due-alert ${urgencyClass}`} role="alert">
          <span className="alert-icon">
            {isOverdue || isCritical ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            )}
          </span>
          <div className="alert-body">
            <div className="alert-title">{isOverdue ? 'Rent overdue' : isCritical ? 'Rent due today' : 'Rent due soon'}</div>
            <div className="alert-sub">
              {isOverdue
                ? `Was due on ${fmtDate(due.dueDate)} — ${Math.abs(due.daysLeft)} day(s) overdue.`
                : isCritical
                  ? `Due today (${fmtDate(due.dueDate)}).`
                  : `Due in ${due.daysLeft} day(s), on ${fmtDate(due.dueDate)}.`}
            </div>
          </div>
          <div className="alert-side">
            {due.amountDue != null && <span className="alert-amount">{peso(due.amountDue)}</span>}
            <Link to="/billing-statement" className="alert-link">View bill</Link>
          </div>
          <button className="dismiss-btn" onClick={dismissAlert} aria-label="Dismiss due-date alert" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      <section className="overview-panel" aria-label="Account and billing overview">
        <div className="overview-fields">
          <div className="overview-field">
            <span className="overview-label">Name:</span>
            <span className="overview-value">{displayName}</span>
          </div>
          
        </div>

        <div className="overview-stats">
          <div className={`stat-tile${daysClass ? ` ${daysClass}` : ''}`}>
            <span className="stat-tile-label">Days before due</span>
            <span className="stat-tile-value">{daysText}</span>
            <span className="stat-tile-note">{daysNote}</span>
          </div>
          <div className="stat-tile">
            <span className="stat-tile-label">Amount due</span>
            <span className="stat-tile-value">{amountText}</span>
            <span className="stat-tile-note">{paid ? 'Settled for this cycle' : 'Current billing cycle'}</span>
          </div>
          <div className="stat-tile">
            <span className="stat-tile-label">Due date</span>
            <span className="stat-tile-value stat-tile-date">{dueDateText}</span>
            <span className="stat-tile-note">
              <Link className="stat-tile-link" to="/billing-statement">View statement →</Link>
            </span>
          </div>
        </div>
      </section>

      {due && nextStatus !== 'none' && (
        <section className={`next-payment-card ${nextStatus}`} aria-labelledby="next-payment-title">
          <div className="next-payment-head">
            <div>
              <h2 id="next-payment-title">Next Payment Due</h2>
              <p className="next-payment-sub">Your monthly rent cycle</p>
            </div>
            <span className="next-payment-badge">{nextStatusLabel}</span>
          </div>

          <div className="next-payment-grid">
            <div className="next-payment-item">
              <span className="next-payment-label">Next rental due date</span>
              <strong className="next-payment-value">{nextDueDate}</strong>
            </div>
            <div className="next-payment-item">
              <span className="next-payment-label">Upcoming rental amount</span>
              <strong className="next-payment-value">{nextAmount}</strong>
            </div>
            <div className="next-payment-item">
              <span className="next-payment-label">Days remaining</span>
              <strong className="next-payment-value">{nextDays}</strong>
              <span className="next-payment-note">{nextDaysNote}</span>
            </div>
            <div className="next-payment-item">
              <span className="next-payment-label">Payment status</span>
              <strong className="next-payment-value">{nextStatusLabel}</strong>
              <span className="next-payment-note">{nextNote}</span>
            </div>
          </div>
        </section>
      )}

      <div className="dash-grid">
        <Link to="/pay-now" className="dash-card qr-card">
          <div className="dash-card-head">
            <h2>QR Code Payment</h2>
            <span className="dash-link">Pay now →</span>
          </div>

          <div className="qr-stage">
            {gcashQr ? (
              <img src={gcashQr} alt="Landlady GCash QR code" />
            ) : (
              <div className="qr-empty">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
                </svg>
                <span>QR code not uploaded yet</span>
              </div>
            )}
          </div>

          <div className="qr-meta">
            <div className="qr-account">
              <span className="qr-account-name">{gcashAccount}</span>
              {gcashNumber && <span className="qr-account-number">{gcashNumber}</span>}
            </div>
            <p>Scan with GCash or Maya, then upload your receipt in Pay Now for approval.</p>
          </div>
        </Link>

        <div className="dash-side">
          <section className="dash-card receipts-card" aria-labelledby="dash-receipts">
            <div className="dash-card-head">
              <h2 id="dash-receipts">Receipt History</h2>
              <Link className="dash-link" to="/receipts">View all →</Link>
            </div>

            {receipts === null && <p className="dash-empty">Loading receipts…</p>}
            {receipts?.length === 0 && <p className="dash-empty">No approved receipts yet. They appear here after the landlady verifies a payment.</p>}

            {receipts?.length > 0 && (
              <ul className="receipt-list">
                {receipts.slice(0, 3).map((receipt) => (
                  <li key={receipt._id || receipt.referenceNumber}>
                    <Link to="/receipts">
                      <span className="receipt-ref">{receipt.receiptNumber || receipt.referenceNumber || 'Receipt'}</span>
                      <span className="receipt-date">{shortDate(receipt.paymentDate || receipt.paidAt || receipt.createdAt)}</span>
                      <span className="receipt-amt">{peso(receipt.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="dash-card lease-card" aria-labelledby="dash-lease">
            <div className="dash-card-head">
              <h2 id="dash-lease">Unit &amp; Lease</h2>
              <Link className="dash-link" to="/unit-lease">View →</Link>
            </div>

            {lease === null && <p className="dash-empty">Loading unit details…</p>}
            {lease && !lease.hasLease && <p className="dash-empty">No unit assigned yet. Reserve a room to get started.</p>}

            {lease?.hasLease && (
              <>
                <div className="lease-unit">
                  <span className="lease-room">{lease.unit?.unitNumber || '—'}</span>
                  <span className="lease-type">{lease.unit?.roomType || 'Boarding room'}</span>
                </div>
                <dl className="lease-facts">
                  <div>
                    <dt>Monthly rent</dt>
                    <dd>{peso(lease.parameters?.monthlyRent || lease.unit?.monthlyRent)}</dd>
                  </div>
                  <div>
                    <dt>Lease ends</dt>
                    <dd>{shortDate(lease.stayDates?.endDate)}</dd>
                  </div>
                  <div>
                    <dt>Days remaining</dt>
                    <dd>{lease.stayDates?.daysRemaining ?? '—'}</dd>
                  </div>
                </dl>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
