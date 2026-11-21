import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import useExportDownload from '../../lib/useExportDownload.js';
import { fmtDateShort, peso } from '../../lib/format.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/transactions.css';

const LIMIT = 10;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function Pagination({ page, pages, total, onChange }) {
  if (pages <= 1) return null;
  const from = (page - 1) * LIMIT + 1;
  const to = Math.min(page * LIMIT, total);

  const items = [];
  if (pages <= 7) {
    for (let i = 1; i <= pages; i += 1) items.push(i);
  } else {
    items.push(1);
    if (page > 3) items.push('…');
    for (let i = Math.max(2, page - 1); i <= Math.min(pages - 1, page + 1); i += 1) items.push(i);
    if (page < pages - 2) items.push('…');
    items.push(pages);
  }

  return (
    <div className="pagination">
      <span className="page-info">Showing {from}–{to} of {total} records</span>
      <div className="page-btns">
        <button className="page-btn" type="button" disabled={page === 1} onClick={() => onChange(page - 1)}>
          ← Prev
        </button>
        {items.map((item, index) =>
          item === '…' ? (
            <span className="page-btn" style={{ cursor: 'default', border: 'none' }} key={`gap-${index}`}>…</span>
          ) : (
            <button
              className={`page-btn${item === page ? ' active' : ''}`}
              type="button"
              key={item}
              onClick={() => onChange(item)}
            >
              {item}
            </button>
          )
        )}
        <button className="page-btn" type="button" disabled={page === pages} onClick={() => onChange(page + 1)}>
          Next →
        </button>
      </div>
    </div>
  );
}

function QrSettingsModal({ onClose, onSaved }) {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({ gcashAccountName: '', gcashAccountNumber: '', mayaAccountName: '', mayaAccountNumber: '', instructions: '' });
  const [gcashFile, setGcashFile] = useState(null);
  const [mayaFile, setMayaFile] = useState(null);
  const [preview, setPreview] = useState({ gcash: '', maya: '' });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);
  // Remounts the file inputs so the old file name is cleared after a save.
  const [fileKey, setFileKey] = useState(0);

  useEffect(() => {
    apiFetch('/api/landlady/payment-qr')
      .then((data) => {
        const s = data.settings || data;
        setSettings(s);
        setForm({
          gcashAccountName: s.gcashAccountName || '',
          gcashAccountNumber: s.gcashAccountNumber || '',
          mayaAccountName: s.mayaAccountName || '',
          mayaAccountNumber: s.mayaAccountNumber || '',
          instructions: s.instructions || '',
        });
      })
      .catch(() => setSettings({}));
  }, []);

  const pickFile = (which) => (event) => {
    const file = event.target.files?.[0] || null;
    if (which === 'gcash') setGcashFile(file);
    else setMayaFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      setPreview((prev) => ({ ...prev, [which]: url }));
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const body = new FormData();
      body.append('gcashAccountName', form.gcashAccountName);
      body.append('gcashAccountNumber', form.gcashAccountNumber);
      body.append('mayaAccountName', form.mayaAccountName);
      body.append('mayaAccountNumber', form.mayaAccountNumber);
      body.append('instructions', form.instructions);
      if (gcashFile) body.append('gcashQr', gcashFile);
      if (mayaFile) body.append('mayaQr', mayaFile);

      const data = await apiFetch('/api/landlady/payment-qr', { method: 'POST', body });
      // Stay open with the saved image in view: the page alert sits behind the
      // modal backdrop, so the confirmation has to live in here.
      if (data.settings) setSettings(data.settings);
      setPreview({ gcash: '', maya: '' });
      setGcashFile(null);
      setMayaFile(null);
      setFileKey((key) => key + 1);
      setStatus({ ok: true, message: data.message || 'QR settings saved and deployed to tenants.' });
      onSaved?.(data.settings || null);
    } catch (err) {
      setStatus({ ok: false, message: err.message || 'Failed to save QR settings.' });
    } finally {
      setSaving(false);
    }
  };

  const gcashSrc = preview.gcash || settings?.gcashQrUrl || '';
  const mayaSrc = preview.maya || settings?.mayaQrUrl || '';

  return (
    <div className="modal-backdrop open" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-title">📱 Manage GCash / Maya QR Codes</div>
        <div className="modal-sub">Upload QR codes so tenants can scan and pay directly from their phones.</div>

        {status && (
          <div className={`qr-status-msg${status.ok ? ' ok' : ''}`} role="status">
            {status.message}
          </div>
        )}

        <form onSubmit={submit}>
          <div className="modal-section">
            <h4>GCash</h4>
            <div className="form-row">
              <div className="form-group">
                <label>Account Name</label>
                <input
                  type="text"
                  placeholder="e.g. Emerita Malolot"
                  value={form.gcashAccountName}
                  onChange={(e) => setForm((prev) => ({ ...prev, gcashAccountName: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>GCash Number</label>
                <input
                  type="text"
                  placeholder="09XX XXX XXXX"
                  value={form.gcashAccountNumber}
                  onChange={(e) => setForm((prev) => ({ ...prev, gcashAccountNumber: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-group" style={{ marginTop: 10 }}>
              <label>GCash QR Code Image</label>
              <input key={`gcash-${fileKey}`} type="file" accept="image/*" onChange={pickFile('gcash')} />
              {gcashSrc && <img className="qr-preview" src={gcashSrc} alt="GCash QR preview" />}
            </div>
          </div>

          <div className="modal-section">
            <h4>Maya / PayMaya</h4>
            <div className="form-row">
              <div className="form-group">
                <label>Account Name</label>
                <input
                  type="text"
                  placeholder="e.g. Emerita Malolot"
                  value={form.mayaAccountName}
                  onChange={(e) => setForm((prev) => ({ ...prev, mayaAccountName: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Maya Number</label>
                <input
                  type="text"
                  placeholder="09XX XXX XXXX"
                  value={form.mayaAccountNumber}
                  onChange={(e) => setForm((prev) => ({ ...prev, mayaAccountNumber: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-group" style={{ marginTop: 10 }}>
              <label>Maya QR Code Image</label>
              <input key={`maya-${fileKey}`} type="file" accept="image/*" onChange={pickFile('maya')} />
              {mayaSrc && <img className="qr-preview" src={mayaSrc} alt="Maya QR preview" />}
            </div>
          </div>

          <div className="modal-section">
            <h4>Payment Instructions (optional)</h4>
            <div className="form-group">
              <textarea
                placeholder="e.g. After paying, upload your screenshot in the tenant portal for verification."
                value={form.instructions}
                onChange={(e) => setForm((prev) => ({ ...prev, instructions: e.target.value }))}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-outline" onClick={onClose}>Close</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : '💾 Save QR Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const receiptSrc = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  const img = value.trim();
  if (/^data:image\//.test(img) || /^https?:\/\//.test(img)) return img;
  if (img.startsWith('uploads/') || img.startsWith('/uploads/')) return `/${img.replace(/^\/+/, '')}`;
  return '';
};

/* ── Payments waiting for approval ─────────────────────────────── */

function PendingApprovals({ showAlert, onReviewed }) {
  const [items, setItems] = useState(null);
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch('/api/landlady/payments/pending');
      setItems(data.payments || []);
    } catch (err) {
      setItems([]);
      showAlert(err.message || 'Could not load pending payments.');
    }
  }, [showAlert]);

  useEffect(() => {
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const reviewPayment = async (status) => {
    setBusy(true);
    try {
      const data = await apiFetch(`/api/landlady/payments/${review.id}/status`, {
        method: 'PATCH',
        body: { status, penaltyAmount: 0 },
      });
      showAlert(`✓ ${data.message}`, true);
      setReview(null);
      await load();
      if (status === 'approved') onReviewed();
    } catch (err) {
      showAlert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const list = items || [];
  const receipt = review ? receiptSrc(review.receiptImage) : '';

  return (
    <>
      <div className="table-card">
        <div className="table-header">
          <div>
            <div className="table-title">Payments waiting for approval</div>
            <div className="table-desc">
              {items === null
                ? 'Loading…'
                : list.length
                  ? `${list.length} tenant receipt${list.length === 1 ? '' : 's'} to review`
                  : 'Nothing waiting. Tenant receipts show up here as soon as they send one.'}
            </div>
          </div>
          <button type="button" className="btn-outline" style={{ padding: '5px 12px', fontSize: 12 }} onClick={load}>
            🔄 Refresh
          </button>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Reference No.</th>
                <th>Tenant</th>
                <th>Amount</th>
                <th>Method</th>
                <th>For</th>
                <th>Submitted</th>
                <th>Proof</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items !== null && list.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="state-box">
                      <div className="icon">✅</div>
                      <div className="ttl">No payments waiting</div>
                      <div className="msg">Tenant receipts appear here for approval.</div>
                    </div>
                  </td>
                </tr>
              )}
              {list.map((item) => {
                const src = receiptSrc(item.receiptImage);
                const month = item.billing?.billingMonth
                  ? new Date(item.billing.billingMonth).toLocaleDateString('en-PH', {
                    month: 'long', year: 'numeric', timeZone: 'UTC',
                  })
                  : '';
                return (
                  <tr key={item.id}>
                    <td className="cell-mono">{item.referenceNumber}</td>
                    <td>
                      <strong>{item.tenant?.name || 'Tenant'}</strong>
                      <br />
                      <span style={{ fontSize: 11, color: 'var(--a-muted)' }}>{item.tenant?.email || ''}</span>
                    </td>
                    <td><strong style={{ color: 'var(--a-teal)' }}>{peso(item.amount)}</strong></td>
                    <td><span className={`status-pill ${item.method}`}>{item.method}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>
                      {item.type}{month ? ` · ${month}` : ''}
                    </td>
                    <td>{fmtDateShort(item.createdAt)}</td>
                    <td>
                      {src ? (
                        <a className="btn-receipt" href={src} target="_blank" rel="noopener noreferrer">🧾 View</a>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--a-muted)' }}>
                          {item.method === 'cash' ? 'Cash notice' : 'No receipt'}
                        </span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '5px 12px', fontSize: 12 }}
                        onClick={() => setReview(item)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div
        className={`modal-backdrop${review ? ' open' : ''}`}
        onClick={(event) => {
          if (event.target === event.currentTarget && !busy) setReview(null);
        }}
      >
        <div className="modal-card" role="dialog" aria-modal="true" aria-label="Review payment">
          {review && (
            <>
              <div className="modal-title">Review payment</div>
              <div className="modal-sub">
                {review.tenant?.name || 'Tenant'} · {review.referenceNumber}
              </div>

              <div className="modal-section">
                <div className="form-row">
                  <div className="form-group">
                    <label>Amount</label>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{peso(review.amount)}</div>
                  </div>
                  <div className="form-group">
                    <label>Method</label>
                    <div style={{ textTransform: 'uppercase', fontWeight: 700 }}>{review.method}</div>
                  </div>
                </div>
                <div className="form-row" style={{ marginTop: 12 }}>
                  <div className="form-group">
                    <label>For</label>
                    <div style={{ textTransform: 'capitalize' }}>{review.type}</div>
                  </div>
                  <div className="form-group">
                    <label>Submitted</label>
                    <div>{new Date(review.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              </div>

              <div className="modal-section">
                <h4>Proof of payment</h4>
                {receipt ? (
                  <>
                    <a href={receipt} target="_blank" rel="noopener noreferrer">
                      <img
                        src={receipt}
                        alt="Payment receipt"
                        style={{
                          width: '100%', maxHeight: 320, objectFit: 'contain',
                          border: '1px solid var(--a-line)', borderRadius: 10, background: '#fff',
                        }}
                      />
                    </a>
                    <a
                      href={receipt}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-block', marginTop: 8, fontSize: 12, fontWeight: 600, color: 'var(--a-teal)' }}
                    >
                      Open receipt in a new tab
                    </a>
                  </>
                ) : (
                  <div className="table-desc">
                    {review.method === 'cash'
                      ? 'No image attached. This is a cash payment notice — approve only after receiving the cash.'
                      : 'No receipt image was attached to this payment.'}
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-outline" onClick={() => setReview(null)} disabled={busy}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ color: '#991b1b', borderColor: '#f3c9cd' }}
                  onClick={() => reviewPayment('rejected')}
                  disabled={busy}
                >
                  Reject
                </button>
                <button type="button" className="btn-primary" onClick={() => reviewPayment('approved')} disabled={busy}>
                  {busy ? 'Saving…' : 'Approve payment'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default function AdminTransactions() {
  const [alert, showAlert] = useAlert();
  const [filters, setFilters] = useState({ type: 'all', method: 'all', month: 'all', tenantId: '' });
  const [tenants, setTenants] = useState([]);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [qr, setQr] = useState(null);
  const requestId = useRef(0);
  const { busyKey, error: exportError, blocked, run } = useExportDownload();

  const loadQr = useCallback(() => {
    apiFetch('/api/landlady/payment-qr')
      .then((data) => setQr(data.settings || data))
      .catch(() => {
        /* indicator only: the modal loads the same data again */
      });
  }, []);

  const load = useCallback(
    async (nextPage = 1) => {
      const id = ++requestId.current;
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: nextPage, limit: LIMIT });
        if (filters.type !== 'all') params.set('type', filters.type);
        if (filters.method !== 'all') params.set('method', filters.method);
        if (filters.month !== 'all') params.set('month', filters.month);
        if (filters.tenantId) params.set('tenantId', filters.tenantId);

        const result = await apiFetch(`/api/landlady/transactions?${params}`);
        if (id !== requestId.current) return;
        setData(result);
        setPage(nextPage);
      } catch (err) {
        if (id === requestId.current) showAlert(err.message || 'Failed to load transactions.');
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [filters, showAlert]
  );

  useEffect(() => {
    apiFetch('/api/landlady/tenants')
      .then((result) => setTenants(result.tenants || []))
      .catch(() => {});
    loadQr();
  }, [loadQr]);

  useEffect(() => {
    load(1);
  }, [load]);

  const setFilter = (key) => (event) => setFilters((prev) => ({ ...prev, [key]: event.target.value }));

  const reset = () => {
    setFilters({ type: 'all', method: 'all', month: 'all', tenantId: '' });
  };

  const transactions = data?.transactions || [];
  const locked = data?.depositLockRecords?.records || [];
  const summary = data?.summary || {};
  const pagination = data?.pagination || {};

  return (
    <div className="admin-transactions">
      {alert && <div className="alert" role="alert">{alert.message}</div>}

      <div className="page-header">
        <div>
          <h2 className="page-title">Payments &amp; Receipts</h2>
          <p className="page-subtitle">
            Approve the tenant receipts waiting at the top, then review every verified payment with filtering,
            running totals, and official receipts.
          </p>
        </div>
        <div className="qr-tools">
          <span className={`qr-badge${qr?.gcashQrUrl ? ' on' : ''}`} title={qr?.gcashQrUrl ? 'GCash QR uploaded' : 'No GCash QR uploaded yet'}>
            {qr?.gcashQrUrl ? <img src={qr.gcashQrUrl} alt="GCash QR" /> : <span className="qr-none">–</span>}
            GCash
          </span>
          <span className={`qr-badge${qr?.mayaQrUrl ? ' on' : ''}`} title={qr?.mayaQrUrl ? 'Maya QR uploaded' : 'No Maya QR uploaded yet'}>
            {qr?.mayaQrUrl ? <img src={qr.mayaQrUrl} alt="Maya QR" /> : <span className="qr-none">–</span>}
            Maya
          </span>
          <button type="button" className="btn-qr" onClick={() => setQrOpen(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
            Manage GCash / Maya QRs
          </button>
        </div>
      </div>

      <PendingApprovals showAlert={showAlert} onReviewed={() => load(page)} />

      {exportError && <div className="alert" role="alert">{exportError}</div>}

      <div className="metric-grid">
        <div className="metric-card teal">
          <div className="metric-icon">💵</div>
          <div className="metric-val">{peso(summary.filteredTotalAmount || 0)}</div>
          <div className="metric-lbl">Total Filtered Amount</div>
          <div className="metric-sub">{summary.filteredCount || 0} verified transactions</div>
        </div>
        <div className="metric-card slate">
          <div className="metric-icon">🧾</div>
          <div className="metric-val">{Number(summary.filteredCount || 0).toLocaleString()}</div>
          <div className="metric-lbl">Total Records Found</div>
          <div className="metric-sub">Page {page} of {pagination.totalPages || 1}</div>
        </div>
        <div className="metric-card amber">
          <div className="metric-icon">🔒</div>
          <div className="metric-val">{data?.depositLockRecords?.lockedUnitsCount ?? locked.length}</div>
          <div className="metric-lbl">Locked Reservation Units</div>
          <div className="metric-sub">Holding deposits active</div>
        </div>
      </div>

      <div className="filter-card">
        <div className="filter-grid">
          <div className="filter-group">
            <label>Payment Type</label>
            <select value={filters.type} onChange={setFilter('type')}>
              <option value="all">All Types</option>
              <option value="rent">Rent</option>
              <option value="reservation">Reservation</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="filter-group">
            <label>Payment Method</label>
            <select value={filters.method} onChange={setFilter('method')}>
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="qr">QR / Digital</option>
            </select>
          </div>
          <div className="filter-group">
            <label>Month Filter</label>
            <select value={filters.month} onChange={setFilter('month')}>
              <option value="all">All Months</option>
              {MONTHS.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label>Filter by Tenant</label>
            <select value={filters.tenantId} onChange={setFilter('tenantId')}>
              <option value="">All Tenants</option>
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name} ({tenant.email})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="filter-actions">
          <button className="btn-primary" type="button" onClick={() => load(1)}>🔎 Apply Filters</button>
          <button className="btn-outline" type="button" onClick={reset}>Reset</button>
        </div>
      </div>

      <div className="table-card">
        <div className="table-header">
          <div>
            <div className="table-title">Verified Transactions</div>
            <div className="table-desc">All approved tenant payments across all channels</div>
          </div>
          <button className="btn-outline" style={{ padding: '5px 12px', fontSize: 12 }} type="button" onClick={() => load(page)}>
            🔄 Refresh
          </button>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Reference No.</th>
                <th>Tenant</th>
                <th>Unit</th>
                <th>Type</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Date Verified</th>
                <th>Official Receipt</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8}>
                    <div className="state-box">
                      <div className="icon">⏳</div>
                      <div className="ttl">Loading verified transactions…</div>
                    </div>
                  </td>
                </tr>
              )}
              {!loading && transactions.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="state-box">
                      <div className="icon">🔎</div>
                      <div className="ttl">No transactions found</div>
                      <div className="msg">Try adjusting your filters or record a new payment.</div>
                    </div>
                  </td>
                </tr>
              )}
              {!loading &&
                transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="cell-mono">{tx.referenceNumber}</td>
                      <td>
                        <strong>{tx.tenant?.name || 'Tenant'}</strong>
                        <br />
                        <span style={{ fontSize: 11, color: 'var(--a-muted)' }}>{tx.tenant?.email || ''}</span>
                      </td>
                      <td>Unit {tx.unit?.unitNumber || 'N/A'}</td>
                      <td><span className={`status-pill ${(tx.type || 'other').toLowerCase()}`}>{tx.type}</span></td>
                      <td><span className={`status-pill ${(tx.method || 'cash').toLowerCase()}`}>{tx.method}</span></td>
                      <td><strong style={{ color: 'var(--a-teal)' }}>{peso(tx.amount)}</strong></td>
                      <td>{fmtDateShort(tx.date)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-receipt"
                          onClick={() => run(`/api/landlady/receipts/${tx.id}/pdf`, tx.id)}
                          disabled={blocked || Boolean(busyKey)}
                        >
                          {busyKey === tx.id ? 'Generating…' : '📄 Download PDF'}
                        </button>
                      </td>
                    </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!loading && (
          <Pagination page={page} pages={pagination.totalPages || 1} total={pagination.totalRecords || 0} onChange={load} />
        )}
      </div>

      <div className="table-card">
        <div className="table-header">
          <div>
            <div className="table-title">🔒 Reservation Deposit Lock Records</div>
            <div className="table-desc">Units currently locked and reserved by incoming tenants</div>
          </div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Unit No.</th>
                <th>Room Type</th>
                <th>Reserved By</th>
                <th>Deposit Amount</th>
                <th>Status</th>
                <th>Reference No.</th>
                <th>Reservation Date</th>
              </tr>
            </thead>
            <tbody>
              {locked.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="state-box">
                      <div className="icon">🔓</div>
                      <div className="ttl">No locked units</div>
                      <div className="msg">No room units are currently held by pending or approved reservations.</div>
                    </div>
                  </td>
                </tr>
              )}
              {locked.map((unit, index) => (
                <tr key={index}>
                  <td><strong>Unit {unit.unitNumber}</strong></td>
                  <td>{unit.roomType || 'Standard'}</td>
                  <td><strong>{unit.reservedBy}</strong></td>
                  <td><strong style={{ color: 'var(--a-teal)' }}>{peso(unit.depositAmount)}</strong></td>
                  <td><span className="status-pill locked">🔒 Locked</span></td>
                  <td className="cell-mono">{unit.referenceNumber || '—'}</td>
                  <td>{fmtDateShort(unit.reservationDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {qrOpen && (
        <QrSettingsModal
          onClose={() => setQrOpen(false)}
          onSaved={(settings) => (settings ? setQr(settings) : loadQr())}
        />
      )}
    </div>
  );
}
