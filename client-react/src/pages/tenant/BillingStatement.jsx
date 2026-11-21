import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import useExportDownload from '../../lib/useExportDownload.js';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate, peso } from '../../lib/format.js';
import '../../styles/tenant/billing.css';

const badgeClass = (status) => {
  const s = (status || '').toLowerCase();
  if (s.includes('paid')) return 'paid';
  if (s.includes('overdue')) return 'overdue';
  if (s.includes('pending')) return 'approaching';
  return 'unpaid';
};

const PrinterIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" />
  </svg>
);

const CardIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <line x1="2" y1="10" x2="22" y2="10" />
  </svg>
);

const FlagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <line x1="4" y1="22" x2="4" y2="15" />
  </svg>
);

export default function BillingStatement() {
  const showToast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reportItem, setReportItem] = useState('');
  const [reportMessage, setReportMessage] = useState('');
  const [sending, setSending] = useState(false);
  const reportRef = useRef(null);
  const { busyKey, error: exportError, blocked, run } = useExportDownload();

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

  const rent = data?.lines?.rent ?? 1100;
  const applianceFees = data?.lines?.applianceFees || [];
  const penalty = data?.lines?.penalty;
  const utilities = data?.lines?.utilities || [];

  const chargeOptions = [
    { value: 'Monthly room rent', label: 'Monthly room rent' },
    ...applianceFees.map((a) => ({ value: a.name, label: `${a.name} (appliance)` })),
    ...utilities.map((u) => ({ value: u.label, label: `${u.label} (utility)` })),
    ...(penalty && penalty.amount > 0
      ? [{ value: 'Late payment penalty', label: 'Late payment penalty' }]
      : []),
    { value: 'Other', label: 'Other / not listed' },
  ];

  const openReport = () => {
    setReportItem(chargeOptions[0].value);
    setReportMessage('');
    reportRef.current?.showModal();
  };

  const closeReport = () => reportRef.current?.close();

  const sendReport = async (event) => {
    event.preventDefault();
    const message = reportMessage.trim();
    if (message.length < 5) {
      showToast('Please describe what looks wrong with this charge.');
      return;
    }
    setSending(true);
    try {
      await apiFetch('/api/tenant/statement/report', {
        method: 'POST',
        body: { item: reportItem, message },
      });
      closeReport();
      setReportMessage('');
      showToast('Report sent to the landlady.', 4000);
    } catch (err) {
      showToast(err.message || 'Could not send the report.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="billing-page">
      <header className="billing-head">
        <div>
          <h1>Current Billing Statement</h1>
          <p>View and track your current billing  statement.</p>
        </div>
        {data && (
          <button type="button" className="bill-report-btn" onClick={openReport}>
            <FlagIcon />
            Report an item
          </button>
        )}
      </header>

      <section className="billing-meta" aria-label="Statement details">
        <div className="billing-meta-item">
          <span className="billing-meta-label">Tenant name</span>
          <span className="billing-meta-value">{data ? data.tenantName || 'Tenant' : '—'}</span>
        </div>
        <div className="billing-meta-item">
          <span className="billing-meta-label">Room / unit</span>
          <span className="billing-meta-value">{data ? data.roomUnit || 'Not assigned' : '—'}</span>
        </div>
        <div className="billing-meta-item">
          <span className="billing-meta-label">Billing period</span>
          <span className="billing-meta-value">
            {data
              ? data.billingMonth
                ? new Date(data.billingMonth).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })
                : 'Current cycle'
              : '—'}
          </span>
        </div>
        <div className="billing-meta-item">
          <span className="billing-meta-label">Due date</span>
          <span className="billing-meta-value">{data?.dueDate ? fmtDate(data.dueDate) : '—'}</span>
        </div>
        <div className="billing-meta-item">
          <span className="billing-meta-label">Status</span>
          <span>
            {data ? (
              <span className={`badge ${badgeClass(data.status)}`}>{data.status || 'Unpaid'}</span>
            ) : (
              <span className="badge unpaid">Loading…</span>
            )}
          </span>
        </div>
      </section>

      <section className="billing-lines" aria-labelledby="billing-lines-title">
        <h2 id="billing-lines-title">Charges this cycle</h2>

        <table className="bill-table" aria-label="Itemized billing breakdown">
          <thead>
            <tr>
              <th>Description</th>
              <th className="bill-cat">Category</th>
              <th className="bill-amt">Amount (PHP)</th>
            </tr>
          </thead>
          <tbody>
            {!data && (
              <tr>
                <td colSpan={3} className="bill-empty">{error || 'Loading itemized statement…'}</td>
              </tr>
            )}

            {data && (
              <>
                <tr>
                  <td>
                    <span className="bill-line-name">Monthly room rent</span>
                    <span className="bill-line-note">Standard monthly accommodation charge</span>
                  </td>
                  <td className="bill-cat"><span className="bill-tag rent">Rent</span></td>
                  <td className="bill-amt">{peso(rent)}</td>
                </tr>

                {applianceFees.map((a, i) => (
                  <tr key={`appliance-${i}`}>
                    <td>
                      <span className="bill-line-name">{a.name}</span>
                      <span className="bill-line-note">Approved tenant appliance charge</span>
                    </td>
                    <td className="bill-cat"><span className="bill-tag appliance">Appliance</span></td>
                    <td className="bill-amt">{peso(a.amount)}</td>
                  </tr>
                ))}

                {applianceFees.length === 0 && (
                  <tr className="bill-line-muted">
                    <td><span className="bill-line-name">Additional appliance fees</span></td>
                    <td className="bill-cat">—</td>
                    <td className="bill-amt">None</td>
                  </tr>
                )}

                {penalty && penalty.amount > 0 ? (
                  <tr className="bill-line-penalty">
                    <td>
                      <span className="bill-line-name">Late payment penalty</span>
                      <span className="bill-line-note">
                        {penalty.reason || `${penalty.daysLate} days past grace period`}
                      </span>
                    </td>
                    <td className="bill-cat"><span className="bill-tag penalty">Penalty</span></td>
                    <td className="bill-amt">{peso(penalty.amount)}</td>
                  </tr>
                ) : (
                  <tr className="bill-line-muted">
                    <td><span className="bill-line-name">Late payment penalty</span></td>
                    <td className="bill-cat">—</td>
                    <td className="bill-amt">None</td>
                  </tr>
                )}

                {utilities.map((u, i) => (
                  <tr key={`utility-${i}`}>
                    <td>
                      <span className="bill-line-name">{u.label}</span>
                      <span className="bill-line-note">Monthly shared utility</span>
                    </td>
                    <td className="bill-cat"><span className="bill-tag utility">Utility</span></td>
                    <td className="bill-amt">{peso(u.amount)}</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </section>

      <section className="billing-total" aria-label="Total amount due">
        <div>
          <span className="billing-total-label">Total amount due</span>
          <span className="billing-total-note">
            {data?.dueDate ? `Due ${fmtDate(data.dueDate)}` : 'Rent, appliances, utilities & penalties'}
          </span>
        </div>
        <span className="billing-total-amount">{peso(data?.totalDue || 0)}</span>
      </section>

      <div className="billing-actions">
        <section className="billing-action" aria-labelledby="billing-print-title">
          <span className="billing-action-icon"><PrinterIcon /></span>
          <div className="billing-action-text">
            <h2 id="billing-print-title">Download PDF</h2>
            <p>Save a PDF copy of this statement for your records.</p>
            {exportError && <p role="alert" style={{ color: '#b91c1c', fontSize: 12, marginTop: 4 }}>{exportError}</p>}
          </div>
          <button
            type="button"
            className="bill-btn bill-btn-ghost"
            onClick={() => run('/api/tenant/statement/export/pdf', 'statement')}
            disabled={blocked || Boolean(busyKey)}
          >
            {busyKey ? 'Generating…' : 'Download PDF'}
          </button>
        </section>

        <section className="billing-action billing-action-pay" aria-labelledby="billing-pay-title">
          <span className="billing-action-icon"><CardIcon /></span>
          <div className="billing-action-text">
            <h2 id="billing-pay-title">Pay Now</h2>
            <p>Scan the QR, send GCash or Maya, or schedule a cash handover.</p>
          </div>
          <Link to="/pay-now" className="bill-btn bill-btn-primary">
            Pay {peso(data?.totalDue || 0)}
          </Link>
        </section>
      </div>

      <dialog id="bill-report-dialog" ref={reportRef} aria-labelledby="bill-report-title">
        <form className="bill-report" onSubmit={sendReport}>
          <div className="bill-report-head">
            <h2 id="bill-report-title">Report a billing item</h2>
            <button type="button" className="bill-report-close" onClick={closeReport} aria-label="Close">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <p className="bill-report-hint">
            Tell the landlady which charge looks wrong and why. Your report appears in her notifications.
          </p>

          <label className="bill-report-field">
            Charge
            <select value={reportItem} onChange={(e) => setReportItem(e.target.value)}>
              {chargeOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="bill-report-field">
            Message
            <textarea
              rows={4}
              maxLength={500}
              value={reportMessage}
              onChange={(e) => setReportMessage(e.target.value)}
              placeholder="e.g. I was charged for an electric fan I do not use."
              required
            />
          </label>

          <div className="bill-report-foot">
            <button type="button" className="bill-btn bill-btn-ghost" onClick={closeReport}>
              Cancel
            </button>
            <button type="submit" className="bill-btn bill-btn-primary" disabled={sending}>
              {sending ? 'Sending…' : 'Send report'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
