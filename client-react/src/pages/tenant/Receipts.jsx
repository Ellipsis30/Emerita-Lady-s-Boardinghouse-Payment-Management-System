import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate } from '../../lib/format.js';
import '../../styles/tenant/receipts.css';

const MONTHS = [
  ['1', 'January'], ['2', 'February'], ['3', 'March'], ['4', 'April'],
  ['5', 'May'], ['6', 'June'], ['7', 'July'], ['8', 'August'],
  ['9', 'September'], ['10', 'October'], ['11', 'November'], ['12', 'December'],
];

const pesoFull = (amount) =>
  Number(amount || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });

const methodInfo = (method) => {
  const m = (method || '').toLowerCase();
  if (m === 'cash') return { icon: 'cash', label: 'Cash' };
  if (m === 'stripe') return { icon: 'card', label: 'Card' };
  if (m === 'bank') return { icon: 'card', label: 'Bank transfer' };
  return { icon: 'qr', label: 'GCash / Maya' };
};

const typeLabel = (type) => {
  const t = (type || '').toLowerCase();
  if (t === 'rent') return 'Monthly rent';
  if (t === 'reservation') return 'Reservation fee';
  return 'Payment';
};

const receiptImageSrc = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  const img = value.trim();
  if (/^data:image\/(png|jpeg|webp);base64,/.test(img) || /^https?:\/\//.test(img)) return img;
  if (img.startsWith('uploads/') || img.startsWith('/uploads/')) return `/${img.replace(/^\/+/, '')}`;
  return '';
};

// Minimalist line icons, same weight as the tenant nav.
const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

const QrIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <path d="M14 14h3v3h-3z" />
    <path d="M20 14v.01M20 20v.01M17 20v.01" />
  </svg>
);

const CardIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="2" y="5" width="20" height="14" rx="2.5" />
    <line x1="2" y1="10" x2="22" y2="10" />
  </svg>
);

const CashIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="2" y="6" width="20" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 12h.01M18 12h.01" />
  </svg>
);

const ReceiptIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z" />
    <path d="M9 8h6M9 12h6" />
  </svg>
);

const ChevronLeftIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

const ChevronRightIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="m4 12 5 5L20 6" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const MethodIcon = ({ kind }) => {
  if (kind === 'cash') return <CashIcon />;
  if (kind === 'card') return <CardIcon />;
  return <QrIcon />;
};

export default function Receipts() {
  const showToast = useToast();
  const dialogRef = useRef(null);

  const [filters, setFilters] = useState({ month: '', year: '' });
  const [applied, setApplied] = useState({ month: '', year: '' });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [payments, setPayments] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setPayments(null);

    const params = new URLSearchParams({ page: String(Math.max(1, page)), limit: '10' });
    if (applied.month) params.set('month', applied.month);
    if (applied.year) params.set('year', applied.year);

    apiFetch(`/api/tenant/receipts?${params}`)
      .then((data) => {
        if (cancelled) return;
        setPayments(data?.payments || []);
        setPage(data?.pagination?.page || 1);
        setPages(Math.max(1, data?.pagination?.pages || 1));
        setTotal(data?.pagination?.total || 0);
      })
      .catch(() => {
        if (cancelled) return;
        setPayments([]);
        setPage(1);
        setPages(1);
        setTotal(0);
      });

    return () => {
      cancelled = true;
    };
  }, [page, applied]);

  const openDetail = async (paymentId) => {
    try {
      const data = await apiFetch(`/api/tenant/receipts/${encodeURIComponent(paymentId)}`);
      if (!data?.receipt) throw new Error('missing');
      setDetail(data.receipt);
      // Render happens after state lands; showModal in the effect below.
    } catch {
      showToast('Could not load this receipt.');
    }
  };

  useEffect(() => {
    if (detail && dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
  }, [detail]);

  const closeDetail = () => {
    dialogRef.current?.close();
    setDetail(null);
  };

  const hasFilters = Boolean(applied.month || applied.year);

  return (
    <>
      <div className="receipts-page">
        <section className="receipts-toolbar" aria-labelledby="receipt-heading">
          <div className="receipts-toolbar-text">
            <h1 id="receipt-heading">Receipt History</h1>
            <p>Approved payments and official transaction records.</p>
          </div>

          <div className="receipts-filters" role="group" aria-label="Filter receipts">
            <select
              aria-label="Filter by month"
              value={filters.month}
              onChange={(e) => setFilters((f) => ({ ...f, month: e.target.value }))}
            >
              <option value="">All months</option>
              {MONTHS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <input
              type="number"
              min="1900"
              max="9999"
              inputMode="numeric"
              aria-label="Filter by year"
              placeholder="Year"
              value={filters.year}
              onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}
            />
            <button
              className="receipts-apply"
              type="button"
              onClick={() => {
                setPage(1);
                setApplied(filters);
              }}
            >
              Apply
            </button>
            <button
              className="receipts-clear"
              type="button"
              disabled={!hasFilters && !filters.month && !filters.year}
              onClick={() => {
                setFilters({ month: '', year: '' });
                setPage(1);
                setApplied({ month: '', year: '' });
              }}
            >
              Clear
            </button>
          </div>
        </section>

        <section className="receipts-card" aria-live="polite">
          <div className="receipts-list">
            {payments === null && (
              <div className="receipts-state">Loading receipts…</div>
            )}

            {payments !== null && payments.length === 0 && (
              <div className="receipts-state receipts-empty">
                <span className="receipts-empty-icon"><ReceiptIcon /></span>
                <strong>{hasFilters ? 'No receipts match these filters' : 'No receipts yet'}</strong>
                <p>
                  {hasFilters
                    ? 'Try another month or year.'
                    : 'Approved payments will appear here once the landlady verifies them.'}
                </p>
              </div>
            )}

            {payments?.map((payment) => {
              const date = payment.paymentDate || payment.paidAt || payment.createdAt;
              const reference = payment.receiptNumber || payment.referenceNumber || 'Receipt';
              const method = methodInfo(payment.method || payment.paymentMethod);
              return (
                <div className="receipts-row" key={payment._id || reference}>
                  <span className="receipts-row-icon"><MethodIcon kind={method.icon} /></span>

                  <div className="receipts-row-main">
                    <span className="receipts-ref">{reference}</span>
                    <span className="receipts-meta">
                      {fmtDate(date)} · {typeLabel(payment.type)} · {method.label}
                    </span>
                  </div>

                  <span className="receipts-amount">{pesoFull(payment.amount)}</span>

                  <button
                    className="receipts-view"
                    type="button"
                    aria-label={`View receipt ${reference}`}
                    onClick={() => openDetail(payment._id || payment.referenceNumber)}
                  >
                    View
                    <ChevronRightIcon />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="receipts-pagination">
            <span className="receipts-count">
              {payments === null ? 'Loading…' : `${total} receipt${total === 1 ? '' : 's'} · Page ${page} of ${pages}`}
            </span>
            <div className="receipts-pager">
              <button
                className="receipts-page-btn"
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeftIcon />
              </button>
              <button
                className="receipts-page-btn"
                type="button"
                aria-label="Next page"
                disabled={page >= pages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRightIcon />
              </button>
            </div>
          </div>
        </section>
      </div>

      <dialog id="receipt-dialog" ref={dialogRef} aria-labelledby="receipt-dialog-title" onClose={() => setDetail(null)}>
        <div className="rd-head">
          <div>
            <span className="rd-eyebrow">Receipt</span>
            <h2 id="receipt-dialog-title">Payment details</h2>
          </div>
          <button className="rd-close" type="button" aria-label="Close receipt details" onClick={closeDetail}>
            <CloseIcon />
          </button>
        </div>

        {detail && <ReceiptDetail receipt={detail} />}
      </dialog>
    </>
  );
}

function ReceiptDetail({ receipt }) {
  const billing = receipt.billing || {};
  const date = receipt.paymentDate || receipt.paidAt || receipt.createdAt || new Date();
  const method = methodInfo(receipt.paymentMethod || receipt.method);
  const reference = receipt.receiptNumber || receipt.referenceNumber || 'Receipt';
  const imageSrc = receiptImageSrc(receipt.receiptImage);

  return (
    <div className="rd-body">
      <div className="rd-status">
        <span className="rd-status-icon"><CheckIcon /></span>
        <div>
          <strong>Verified &amp; approved</strong>
          <span>Reviewed by the landlady</span>
        </div>
      </div>

      <div className="rd-amount">
        <span>Total amount paid</span>
        <strong>{pesoFull(receipt.amount)}</strong>
      </div>

      <dl className="rd-rows">
        <div>
          <dt>Reference</dt>
          <dd className="rd-mono">{reference}</dd>
        </div>
        <div>
          <dt>Payment method</dt>
          <dd className="rd-method"><MethodIcon kind={method.icon} />{method.label}</dd>
        </div>
        <div>
          <dt>Date paid</dt>
          <dd>{fmtDate(date)}</dd>
        </div>
        <div>
          <dt>Payment for</dt>
          <dd>{typeLabel(receipt.type)}</dd>
        </div>
        {billing.billingMonth && (
          <div>
            <dt>Billing cycle</dt>
            <dd>{fmtDate(billing.billingMonth)}</dd>
          </div>
        )}
      </dl>

      {imageSrc ? (
        <div className="rd-proof">
          <span>Attached proof</span>
          <img src={imageSrc} alt="Payment receipt" />
        </div>
      ) : (
        <p className="rd-no-proof">No receipt image was attached to this payment.</p>
      )}
    </div>
  );
}
