import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate } from '../../lib/format.js';

const MONTHS = [
  ['1', 'January'], ['2', 'February'], ['3', 'March'], ['4', 'April'],
  ['5', 'May'], ['6', 'June'], ['7', 'July'], ['8', 'August'],
  ['9', 'September'], ['10', 'October'], ['11', 'November'], ['12', 'December'],
];

const pesoFull = (amount) =>
  Number(amount || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });

const methodInfo = (method) => {
  const cash = (method || '').toLowerCase() === 'cash';
  return cash ? { icon: '💵', label: 'Cash' } : { icon: '📲', label: 'GCash / Maya' };
};

const receiptImageSrc = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  const img = value.trim();
  if (/^data:image\/(png|jpeg|webp);base64,/.test(img) || /^https?:\/\//.test(img)) return img;
  if (img.startsWith('uploads/') || img.startsWith('/uploads/')) return `/${img.replace(/^\/+/, '')}`;
  return '';
};

export default function Receipts() {
  const showToast = useToast();
  const dialogRef = useRef(null);

  const [filters, setFilters] = useState({ month: '', year: '' });
  const [applied, setApplied] = useState({ month: '', year: '' });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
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
      })
      .catch(() => {
        if (cancelled) return;
        setPayments([]);
        setPage(1);
        setPages(1);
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

  return (
    <>
      <div className="page-card" style={{ maxWidth: 860 }} aria-labelledby="receipt-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }} id="receipt-heading">Receipt History</h1>
            <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Approved rent payments and official transaction records</p>
          </div>
          <Link
            to="/pay-now"
            className="receipt-button"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', background: 'var(--indigo)', color: '#fff', borderColor: 'var(--indigo)' }}
          >
            💳 Pay Bill
          </Link>
        </div>

        <div className="receipt-filters">
          <label>
            Month
            <select value={filters.month} onChange={(e) => setFilters((f) => ({ ...f, month: e.target.value }))}>
              <option value="">All months</option>
              {MONTHS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Year
            <input
              type="number"
              min="1900"
              max="9999"
              placeholder="Any year"
              value={filters.year}
              onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}
            />
          </label>
          <button
            className="receipt-button"
            type="button"
            onClick={() => {
              setPage(1);
              setApplied(filters);
            }}
          >
            Apply filters
          </button>
          <button
            className="receipt-button"
            type="button"
            onClick={() => {
              setFilters({ month: '', year: '' });
              setPage(1);
              setApplied({ month: '', year: '' });
            }}
          >
            Clear
          </button>
        </div>

        <div id="receipt-list" aria-live="polite">
          {payments === null && (
            <div style={{ textAlign: 'center', padding: '30px 0', color: 'var(--muted)', fontSize: 13 }}>Loading receipts…</div>
          )}
          {payments !== null && payments.length === 0 && (
            <div style={{ padding: '20px 0', color: 'var(--muted)', fontSize: 13 }}>No approved receipts yet.</div>
          )}
          {payments?.map((payment) => {
            const date = payment.paymentDate || payment.paidAt || payment.createdAt;
            const reference = payment.receiptNumber || payment.referenceNumber || 'Receipt';
            const method = methodInfo(payment.method);
            return (
              <div className="receipt-row" key={payment._id || reference}>
                <div>
                  <div className="receipt-title">{reference}</div>
                  <div className="receipt-meta">{fmtDate(date)} · {method.icon} {method.label} · Approved</div>
                </div>
                <div className="receipt-amount">{pesoFull(payment.amount)}</div>
                <button
                  className="receipt-button"
                  type="button"
                  onClick={() => openDetail(payment._id || payment.referenceNumber)}
                >
                  View receipt
                </button>
              </div>
            );
          })}
        </div>

        <div className="receipt-pagination">
          <button className="receipt-button" type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span className="receipt-page-label">Page {page} of {pages}</span>
          <button className="receipt-button" type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      </div>

      <dialog id="receipt-dialog" ref={dialogRef} aria-labelledby="receipt-dialog-title" onClose={() => setDetail(null)}>
        <div className="receipt-dialog-header">
          <h2 id="receipt-dialog-title" style={{ fontSize: 15, fontWeight: 700 }}>Receipt Details</h2>
          <button className="receipt-button" type="button" aria-label="Close receipt details" onClick={closeDetail}>✕</button>
        </div>
        <div className="receipt-detail">{detail && <ReceiptDetail receipt={detail} />}</div>
      </dialog>
    </>
  );
}

function ReceiptDetail({ receipt }) {
  const billing = receipt.billing || {};
  const date = receipt.paymentDate || receipt.paidAt || receipt.createdAt || new Date();
  const methodRaw = (receipt.paymentMethod || receipt.method || 'qr').toLowerCase();
  const method = methodRaw === 'cash' ? '💵 In-Person Cash Payment' : '📲 GCash / Maya QR (Digital)';
  const reference = receipt.receiptNumber || receipt.referenceNumber || 'Receipt';
  const imageSrc = receiptImageSrc(receipt.receiptImage);

  return (
    <>
      <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, padding: '12px 14px', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#047857', textTransform: 'uppercase', letterSpacing: 0.5 }}>Verification Status</div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#065f46', marginTop: 2 }}>✓ Verified &amp; Approved</div>
        </div>
        <span style={{ fontSize: 22 }}>🛡️</span>
      </div>
      <div className="receipt-detail-row"><span>Total Amount Paid</span><strong style={{ color: 'var(--indigo)', fontSize: 15 }}>{pesoFull(receipt.amount)}</strong></div>
      <div className="receipt-detail-row"><span>Transaction Reference</span><strong style={{ fontFamily: 'monospace', fontSize: 13, letterSpacing: 0.5 }}>{reference}</strong></div>
      <div className="receipt-detail-row"><span>Payment Channel</span><strong>{method}</strong></div>
      <div className="receipt-detail-row"><span>Date &amp; Time Paid</span><strong>{fmtDate(date)}</strong></div>
      <div className="receipt-detail-row"><span>Payment For</span><strong>Monthly Room Rent</strong></div>
      {billing.billingMonth && (
        <div className="receipt-detail-row"><span>Billing Cycle</span><strong>{fmtDate(billing.billingMonth)}</strong></div>
      )}
      {imageSrc ? (
        <div style={{ paddingTop: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6, textTransform: 'uppercase' }}>Attached Payment Proof</div>
          <img
            src={imageSrc}
            alt="Payment receipt image"
            style={{ display: 'block', maxWidth: '100%', maxHeight: 280, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--border)', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
          />
        </div>
      ) : (
        <div style={{ padding: 12, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 8, marginTop: 12, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
          🧾 Official Digital E-Receipt Verified by Landlady
        </div>
      )}
    </>
  );
}
