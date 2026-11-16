import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate, peso } from '../../lib/format.js';

const CARDS = [
  {
    to: '/billing-statement',
    icon: '📊',
    iconStyle: { background: '#e0e7ff', color: 'var(--indigo)' },
    title: 'Billing & Breakdown',
    desc: 'Detailed monthly rent breakdown, utility charges, grace period & dynamic penalties.',
    left: 'Current Cycle',
    right: 'Open Breakdown ↗',
    featured: true,
  },
  {
    to: '/receipts',
    icon: '🧾',
    iconStyle: { background: '#ecfdf5', color: '#059669' },
    title: 'Receipt History',
    desc: 'Filter by month/year, paginate receipts, and inspect approved payment proofs.',
    left: 'Approved Records',
    right: 'View Receipts ↗',
  },
  {
    to: '/unit-lease',
    icon: '🏠',
    iconStyle: { background: '#ede9fe', color: '#7c3aed' },
    title: 'Unit & Lease',
    desc: 'Assigned room specifications, stay dates, remaining days & contract parameters.',
    left: 'Active Contract',
    right: 'View Unit ↗',
  },
  {
    to: '/reservation',
    icon: '🔒',
    iconStyle: { background: '#ffe4e6', color: '#e11d48' },
    title: 'Room Reservation',
    desc: 'Select available rooms, lock units, and submit reservation deposit fees.',
    left: 'Pre-tenancy',
    right: 'Reserve Room ↗',
  },
  {
    to: '/pay-now',
    icon: '📲',
    iconStyle: { background: '#ccfbf1', color: '#0d9488' },
    title: 'QR Code Payment',
    desc: 'Auto-generate secure payment QR codes for fast GCash & Maya transfers.',
    left: 'Instant Digital Pay',
    right: 'Pay via QR ↗',
  },
  {
    to: '/profile',
    icon: '👤',
    iconStyle: { background: '#e0f2fe', color: '#0284c7' },
    title: 'Tenant Profile',
    desc: 'Manage account information, registered email address, and security password.',
    left: 'Account Credentials',
    right: 'Edit Profile ↗',
  },
];

export default function Dashboard() {
  const [cutoff, setCutoff] = useState(null);
  const [due, setDue] = useState(null);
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
  const urgencyClass = isOverdue ? 'overdue' : isCritical ? 'critical' : 'approaching';

  let days = { text: '—', cls: '' };
  let amount = '—';
  let dueDateText = '—';

  if (cutoffActive) {
    days =
      cutoff.daysLeft == null
        ? { text: '—', cls: '' }
        : { text: cutoff.daysLeft < 0 ? `${Math.abs(cutoff.daysLeft)} overdue` : String(cutoff.daysLeft), cls: cutoff.daysLeft < 0 || cutoff.daysLeft <= 1 ? 'red' : 'indigo' };
    amount = cutoff.amountDue != null ? peso(cutoff.amountDue) : '—';
    dueDateText = cutoff.dueDate ? fmtDate(cutoff.dueDate) : cutoff.cutOffDate ? fmtDate(cutoff.cutOffDate) : '—';
  } else if (due) {
    if (due.isPaid) {
      days = { text: '✓ Paid', cls: 'green' };
      amount = '₱0.00';
    } else if (due.daysLeft == null) {
      days = { text: '—', cls: '' };
      amount = due.amountDue != null ? peso(due.amountDue) : '—';
    } else {
      days = {
        text: due.daysLeft < 0 ? `${Math.abs(due.daysLeft)} overdue` : String(due.daysLeft),
        cls: due.daysLeft < 0 || due.daysLeft <= 1 ? 'red' : due.daysLeft <= 3 ? 'indigo' : 'green',
      };
      amount = due.amountDue != null ? peso(due.amountDue) : '—';
    }
    dueDateText = due.dueDate ? fmtDate(due.dueDate) : '—';
  }

  const dismissAlert = () => {
    sessionStorage.setItem('dismissed_due_alert', 'true');
    setDismissed(true);
  };

  return (
    <>
      {cutoffActive && (
        <div className="cutoff-banner" role="alert">
          <div className="alert-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div className="alert-body">
            <div className="alert-title">Unpaid bill: service cut-off notice</div>
            <div className="alert-sub">
              {cutoff.cutOffDate
                ? `Cut-off date: ${fmtDate(cutoff.cutOffDate)} · ${cutoff.daysLeft < 0 ? `${Math.abs(cutoff.daysLeft)} day(s) past cut-off` : `${cutoff.daysLeft} day(s) left`}`
                : cutoff.message || 'Your bill remains unpaid. Please pay to avoid service cut-off.'}
              <Link to="/billing-statement" style={{ color: '#b91c1c', fontWeight: 700, textDecoration: 'underline', marginLeft: 6 }}>
                View Bill →
              </Link>
            </div>
            <div className="alert-amount">{cutoff.amountDue != null ? `Amount due: ${peso(cutoff.amountDue)}` : ''}</div>
          </div>
        </div>
      )}

      {alertVisible && (
        <div className={`due-alert ${urgencyClass}`} role="alert">
          <div className="alert-icon">
            {isOverdue || isCritical ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            )}
          </div>
          <div className="alert-body">
            <div className="alert-title">{isOverdue ? '⚠ Rent Overdue!' : isCritical ? '🚨 Rent Due Today!' : '🔔 Rent Due Soon'}</div>
            <div className="alert-sub">
              {isOverdue
                ? `Your rent was due on ${fmtDate(due.dueDate)} — ${Math.abs(due.daysLeft)} day(s) overdue.`
                : isCritical
                  ? `Your rent is due TODAY (${fmtDate(due.dueDate)}).`
                  : `Your rent is due in ${due.daysLeft} day(s) on ${fmtDate(due.dueDate)}.`}
              <Link to="/billing-statement" style={{ color: 'var(--indigo)', fontWeight: 700, textDecoration: 'underline', marginLeft: 6 }}>
                View Bill →
              </Link>
            </div>
            <div className="alert-amount">{due.amountDue != null ? `Amount due: ${peso(due.amountDue)}` : ''}</div>
          </div>
          <button className="dismiss-btn" onClick={dismissAlert} aria-label="Dismiss due-date alert" type="button">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      <div className="stats-strip">
        <div className="stat-box">
          <div className="stat-meta">
            <div className="stat-label">Days Until Due</div>
            <div className={`stat-value ${days.cls}`}>{days.text}</div>
          </div>
          <div className="stat-icon" style={{ background: '#e0e7ff', color: 'var(--indigo)' }}>⏱</div>
        </div>
        <div className="stat-box">
          <div className="stat-meta">
            <div className="stat-label">Amount Due</div>
            <div className="stat-value">{amount}</div>
          </div>
          <div className="stat-icon" style={{ background: '#ecfdf5', color: 'var(--green)' }}>₱</div>
        </div>
        <div className="stat-box">
          <div className="stat-meta">
            <div className="stat-label">Due Date</div>
            <div className="stat-value" style={{ fontSize: 16 }}>{dueDateText}</div>
          </div>
          <div className="stat-icon" style={{ background: '#fef3c7', color: 'var(--amber)' }}>📅</div>
        </div>
      </div>

      <div className="summary-header">
        <span className="section-label">Dashboard Summary</span>
        <span className="summary-hint">Click any section to view &amp; interact ↗</span>
      </div>

      <div className="summary-grid">
        {CARDS.map((card) => (
          <Link key={card.to} to={card.to} className={`summary-card${card.featured ? ' featured' : ''}`}>
            <div className="card-top">
              <div className="card-icon" style={card.iconStyle}>{card.icon}</div>
            </div>
            <div>
              <div className="card-title">{card.title}</div>
              <div className="card-desc">{card.desc}</div>
            </div>
            <div className="card-bottom"><span>{card.left}</span><span>{card.right}</span></div>
          </Link>
        ))}
      </div>
    </>
  );
}
