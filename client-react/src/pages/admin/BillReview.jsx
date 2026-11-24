import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { fmtDateShort, peso } from '../../lib/format.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/bill-review.css';

const tenantName = (bill) => {
  const tenant = bill?.tenant || {};
  return [tenant.firstName, tenant.lastName].filter(Boolean).join(' ') || 'Tenant';
};

const dateOnly = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

export default function AdminBillReview() {
  const [alert, showAlert] = useAlert();
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get('billingId');

  const [bills, setBills] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [review, setReview] = useState(null);
  const [fees, setFees] = useState([]);
  const [rent, setRent] = useState('');
  const [grace, setGrace] = useState(0);
  const [penaltyPerDay, setPenaltyPerDay] = useState(0);
  const [cutOff, setCutOff] = useState('');
  const [busy, setBusy] = useState('');

  const loadReview = useCallback(async (billId) => {
    try {
      const [reviewData, settingsData] = await Promise.all([
        apiFetch(`/api/landlady/billing/${billId}/review`),
        apiFetch(`/api/landlady/billing/${billId}/settings`),
      ]);
      const bill = reviewData.bill;
      setReview(bill);
      setFees(
        (bill.lines || [])
          .filter((line) => line.type === 'appliance')
          .map((line) => ({
            name: String(line.label || ''),
            amount: Number(line.amount) || 0,
            recurring: Boolean(line.recurring),
          }))
      );
      setRent(Number(bill.totals?.rent || 0));
      setGrace(settingsData.bill.gracePeriodDays);
      setPenaltyPerDay(settingsData.bill.penaltyPerDay);
      setCutOff(dateOnly(settingsData.bill.cutOffDate));
    } catch (err) {
      showAlert(err.message || 'Unable to load the bill review.');
    }
  }, [showAlert]);

  const loadBills = useCallback(async () => {
    try {
      const data = await apiFetch('/api/landlady/billing');
      const list = data.bills || [];
      setBills(list);
      if (list.length === 0) {
        setSelectedId(null);
        return;
      }
      const next =
        (requestedId && list.some((bill) => bill.id === requestedId) && requestedId) ||
        (selectedId && list.some((bill) => bill.id === selectedId) && selectedId) ||
        list[0].id;
      setSelectedId(next);
      await loadReview(next);
    } catch (err) {
      setBills([]);
      showAlert(err.message || 'Could not load billing records.');
    }
  }, [loadReview, requestedId, selectedId, showAlert]);

  useEffect(() => {
    loadBills();
    // Load once; switching bills is handled by the select below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickBill = async (billId) => {
    setSelectedId(billId);
    await loadReview(billId);
  };

  const livePenalty = useMemo(() => {
    if (!review) return { daysLate: 0, amount: 0 };
    const graceEnd = new Date(review.dueDate);
    graceEnd.setDate(graceEnd.getDate() + Number(grace || 0));
    const daysLate = new Date() > graceEnd ? Math.ceil((Date.now() - graceEnd) / 86400000) : 0;
    return { daysLate, amount: daysLate * Number(penaltyPerDay || 0) };
  }, [review, grace, penaltyPerDay]);

  const lines = useMemo(() => {
    const list = [
      { type: 'rent', label: 'Rent', amount: Number(rent || 0) },
      ...fees.map((fee) => ({
        type: 'appliance',
        label: fee.name || 'Appliance fee',
        amount: Number.isFinite(fee.amount) ? fee.amount : 0,
        recurring: Boolean(fee.recurring),
      })),
    ];
    if (livePenalty.daysLate > 0) {
      list.push({
        type: 'penalty',
        label: `Late payment penalty (${livePenalty.daysLate} day(s))`,
        amount: livePenalty.amount,
      });
    }
    return list;
  }, [rent, fees, livePenalty]);

  const total = lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);

  const saveReview = async () => {
    if (!selectedId || !review) return;
    if (fees.some((fee) => !fee.name.trim())) {
      showAlert('Each appliance fee must have a name.');
      return;
    }
    if (fees.some((fee) => !Number.isFinite(fee.amount) || fee.amount < 0)) {
      showAlert('Each appliance fee amount must be a number of 0 or more.');
      return;
    }
    setBusy('review');
    try {
      await apiFetch(`/api/landlady/billing/${selectedId}/review`, {
        method: 'PATCH',
        body: {
          rentAmount: Number(rent || 0),
          applianceFees: fees.map((fee) => ({
            name: fee.name.trim(),
            amount: Number(fee.amount),
            recurring: Boolean(fee.recurring),
          })),
        },
      });
      showAlert('Bill review updated successfully.', true);
      await loadReview(selectedId);
    } catch (err) {
      showAlert(err.message || 'Could not save the review.');
    } finally {
      setBusy('');
    }
  };

  const saveSettings = async () => {
    if (!selectedId) return;
    setBusy('settings');
    try {
      await apiFetch(`/api/landlady/billing/${selectedId}/settings`, {
        method: 'PATCH',
        body: {
          gracePeriodDays: Number(grace),
          penaltyPerDay: Number(penaltyPerDay),
          cutOffDate: cutOff || null,
        },
      });
      showAlert('Billing settings saved.', true);
      await loadReview(selectedId);
    } catch (err) {
      showAlert(err.message || 'Could not save billing settings.');
    } finally {
      setBusy('');
    }
  };

  const approve = async () => {
    if (!selectedId) return;
    if (!window.confirm('Approve and send this bill to the tenant?')) return;
    setBusy('approve');
    try {
      await apiFetch(`/api/landlady/billing/${selectedId}/approve-send`, { method: 'POST' });
      showAlert('Bill approved and sent to the tenant.', true);
      await loadBills();
    } catch (err) {
      showAlert(err.message || 'Could not approve and send the bill.');
    } finally {
      setBusy('');
    }
  };

  const resetDraft = async () => {
    if (!selectedId) return;
    if (!window.confirm('Reset this bill back to draft status so you can test the entire workflow again?')) return;
    setBusy('reset');
    try {
      await apiFetch(`/api/landlady/billing/${selectedId}/reset-draft`, { method: 'POST' });
      showAlert('Bill reset to draft status successfully! All features are ready for fresh testing.', true);
      await loadBills();
    } catch (err) {
      showAlert(err.message || 'Could not reset the bill.');
    } finally {
      setBusy('');
    }
  };

  const isSent = review?.reviewStatus === 'sent';

  return (
    <div className="admin-bill-review">
      {alert && (
        <div className={`alert${alert.success ? ' success' : ''}`} role="alert">
          {alert.message}
        </div>
      )}

      {bills === null && <div className="state" role="status">Loading billing records…</div>}
      {bills?.length === 0 && <div className="state">No billing records are available for review.</div>}

      {bills && bills.length > 0 && review && (
        <>
          <section className="card">
            <div className="section-heading">
              <div>
                <h2>Billing record</h2>
                <p>Choose a tenant bill to review its details and settings.</p>
              </div>
              <span className={`status-chip ${isSent ? 'sent' : 'draft'}`}>
                <span className="status-dot" aria-hidden="true" />
                {review.reviewStatus || 'draft'}
              </span>
            </div>

            <div className="bill-select">
              <label className="field-label" htmlFor="bill-select">Select billing record</label>
              <select id="bill-select" value={selectedId || ''} onChange={(e) => pickBill(e.target.value)}>
                {bills.map((bill) => (
                  <option key={bill.id} value={bill.id}>
                    {tenantName(bill)}{bill.roomNumber ? ` (${bill.roomNumber})` : ''} — {fmtDateShort(bill.billingMonth)} ({bill.reviewStatus})
                  </option>
                ))}
              </select>
            </div>

            <div className="summary-grid">
              <div className="summary-item primary">
                <span className="summary-label">Total due</span>
                <span className="summary-value">{peso(total)}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Tenant</span>
                <span className="summary-value">{tenantName(review)}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Room / Unit</span>
                <span className="summary-value">{review.roomNumber || 'Pending assignment'}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Billing month</span>
                <span className="summary-value">{fmtDateShort(review.billingMonth)}</span>
              </div>
              <div className="summary-item">
                <span className="summary-label">Due date</span>
                <span className="summary-value">{fmtDateShort(review.dueDate)}</span>
              </div>
            </div>
          </section>

          <section className="card" id="billing-settings-card">
            <div className="section-heading">
              <div>
                <h2>Billing settings</h2>
                <p>Set the grace period, daily penalty, and cut-off date for this bill.</p>
              </div>
            </div>

            <div className="settings-grid">
              <div className="field">
                <label className="field-label" htmlFor="grace-period">Grace period (days)</label>
                <input
                  id="grace-period"
                  type="number"
                  min="0"
                  step="1"
                  value={grace}
                  onChange={(e) => setGrace(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="penalty-per-day">Penalty per day (₱)</label>
                <input
                  id="penalty-per-day"
                  type="number"
                  min="0"
                  step="1"
                  value={penaltyPerDay}
                  onChange={(e) => setPenaltyPerDay(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cut-off-date">Cut-off date (optional)</label>
                <input
                  id="cut-off-date"
                  type="date"
                  value={cutOff}
                  onChange={(e) => setCutOff(e.target.value)}
                />
              </div>
            </div>

            <div className="info-note">
              <strong>Automatic reminder policy</strong>
              Starts 7 days before the due date and sends daily at 9:00 AM (Asia/Manila). Reminders stop when the
              bill is paid or when the cut-off date is reached. Without a cut-off date, reminders continue until paid.
            </div>

            <div className="card-actions end">
              <button className="btn btn-primary" type="button" onClick={saveSettings} disabled={busy === 'settings'}>
                {busy === 'settings' ? 'Saving…' : 'Save billing settings'}
              </button>
            </div>
          </section>

          <section className="card" id="review-details-card">
            <div className="section-heading">
              <div>
                <h2>Review details</h2>
                <p>Update the rent amount and appliance fees before sending.</p>
              </div>
            </div>

            <div className="amount-grid">
              <div className="field">
                <label className="field-label" htmlFor="rent-amount-input">Rent amount</label>
                <input
                  id="rent-amount-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={rent}
                  onChange={(e) => setRent(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="penalty-amount">Penalty</label>
                <input id="penalty-amount" type="text" readOnly value={peso(livePenalty.amount)} />
              </div>
            </div>

            {isSent && (
              <div className="info-note">
                <strong>Testing mode</strong>
                This bill is marked as sent, but editing and approval stay unlocked so you can test multiple times.
              </div>
            )}

            <div className="section-heading sub">
              <div>
                <h3>Additional appliance fees</h3>
                <p>Enter the amount for each appliance fee.</p>
              </div>
              <button
                className="btn btn-outline btn-small"
                type="button"
                onClick={() => setFees((prev) => [...prev, { name: '', amount: 100, recurring: false }])}
              >
                + Add appliance
              </button>
            </div>

            <div className="fee-editor-list">
              {fees.length === 0 && <div className="fee-empty">No appliance fees added yet.</div>}
              {fees.map((fee, index) => (
                <div className="fee-row" key={index}>
                  <div className="fee-main">
                    <input
                      type="text"
                      value={fee.name}
                      placeholder="Appliance name"
                      maxLength={100}
                      aria-label={`Appliance ${index + 1} name`}
                      onChange={(e) =>
                        setFees((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, name: e.target.value } : item))
                        )
                      }
                    />
                    <label className="fee-recurring">
                      <input
                        type="checkbox"
                        checked={Boolean(fee.recurring)}
                        onChange={(e) =>
                          setFees((prev) =>
                            prev.map((item, i) => (i === index ? { ...item, recurring: e.target.checked } : item))
                          )
                        }
                      />
                      Recurring every month
                    </label>
                  </div>
                  <div className="fee-amount">
                    <span className="fee-currency" aria-hidden="true">₱</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={fee.amount}
                      aria-label={`Appliance ${index + 1} amount`}
                      onChange={(e) =>
                        setFees((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, amount: Number(e.target.value) } : item))
                        )
                      }
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Remove ${fee.name || 'appliance fee'}`}
                    title="Remove appliance fee"
                    onClick={() => setFees((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>

            <div className="total-row">
              <span>Updated total</span>
              <strong>{peso(total)}</strong>
            </div>

            <div className="card-actions split">
              <button
                className="btn btn-ghost"
                type="button"
                onClick={resetDraft}
                disabled={busy === 'reset'}
                title="Reset this bill back to draft status for clean re-testing"
              >
                {busy === 'reset' ? 'Resetting…' : 'Reset to draft'}
              </button>
              <div className="actions-end">
                <button className="btn btn-secondary" type="button" onClick={saveReview} disabled={busy === 'review'}>
                  {busy === 'review' ? 'Saving…' : 'Save review'}
                </button>
                <button className="btn btn-primary" type="button" onClick={approve} disabled={busy === 'approve'}>
                  {busy === 'approve' ? 'Sending…' : 'Approve & send'}
                </button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="section-heading">
              <div>
                <h2>Bill preview</h2>
                <p>Water, electricity, and Wi‑Fi are included in rent.</p>
              </div>
            </div>

            <div className="line-list">
              {lines.map((line, index) => (
                <div className="line-row" key={index}>
                  <span className="line-name">
                    <span className="line-name-main">{line.label || line.type}</span>
                    <span className="line-name-detail">
                      {line.type === 'appliance'
                        ? line.recurring
                          ? 'Recurring monthly appliance fee'
                          : 'One-time appliance fee'
                        : line.type === 'rent'
                          ? 'Water, electricity, and Wi‑Fi included'
                          : 'Calculated at review time'}
                    </span>
                  </span>
                  <span className="line-amount">{peso(line.amount)}</span>
                </div>
              ))}
            </div>

            <div className="total-row">
              <span>Bill total</span>
              <strong>{peso(total)}</strong>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
