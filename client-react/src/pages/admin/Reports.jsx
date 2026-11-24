import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
import useExportDownload from '../../lib/useExportDownload.js';
import '../../styles/admin/reports.css';

const dateString = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

const money = (value) => Number(value || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });

export default function AdminReports() {
  const [alert, showAlert] = useAlert();
  const now = new Date();
  const [from, setFrom] = useState(() => dateString(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))));
  const [to, setTo] = useState(() => dateString(now));
  const [report, setReport] = useState(null);
  const [running, setRunning] = useState(false);
  const { busyKey, error: exportError, blocked, run } = useExportDownload();

  const loadReport = useCallback(async () => {
    setRunning(true);
    try {
      const params = new URLSearchParams({ from, to });
      const data = await apiFetch(`/api/landlady/reports?${params}`);
      setReport(data);
    } catch (err) {
      showAlert(err.message || 'Unable to connect to the server.');
    } finally {
      setRunning(false);
    }
  }, [from, to, showAlert]);

  useEffect(() => {
    loadReport();
    // Run once with the default period; the form re-runs it on submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportParams = () => new URLSearchParams({ from, to }).toString();

  const exportCsv = () => run(`/api/landlady/reports/export.csv?${exportParams()}`, 'csv');

  const exportPdf = () => run(`/api/landlady/reports/export.pdf?${exportParams()}`, 'pdf');

  const financial = report?.financial;
  const operations = report?.operations;
  const periodLabel = report ? `${report.period.from} to ${report.period.to}` : 'Select a reporting period.';

  return (
    <div className="admin-reports">
      {alert && <div className="alert" role="alert">{alert.message}</div>}
      {exportError && <div className="alert" role="alert">{exportError}</div>}

      <header className="print-only print-masthead">
        <div>
          <div className="print-brand">EMERITA LADIES' BOARDING HOUSE</div>
          <div className="print-doc">Admin Portal &middot; Financial and Operational Report</div>
        </div>
        <div className="print-meta">
          <div>{report ? `${report.period.from} to ${report.period.to}` : ''}</div>
          <div>{report ? `Generated ${new Date().toLocaleString('en-PH')}` : ''}</div>
        </div>
      </header>

      <section className="card report-bar" aria-labelledby="report-title">
        <div className="report-bar-head">
          <div>
            <h2 id="report-title" className="report-title">Financial and operational report</h2>
            <p className="report-period">{periodLabel}</p>
          </div>
          <div className="page-actions">
            <button className="btn secondary" type="button" onClick={exportCsv} disabled={blocked || Boolean(busyKey)}>
              {busyKey === 'csv' ? 'Exporting…' : 'Export CSV'}
            </button>
            <button className="btn secondary" type="button" onClick={exportPdf} disabled={blocked || Boolean(busyKey)}>
              {busyKey === 'pdf' ? 'Generating…' : 'Export PDF'}
            </button>
          </div>
        </div>

        <form
          className="filters"
          onSubmit={(event) => {
            event.preventDefault();
            loadReport();
          }}
        >
          <div className="filter-group">
            <label htmlFor="from-date">From</label>
            <input id="from-date" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="filter-group">
            <label htmlFor="to-date">To</label>
            <input id="to-date" type="date" required value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <button className="btn" type="submit" disabled={running}>
            {running ? 'Running…' : 'Run report'}
          </button>
        </form>
      </section>

      <section className="card report-block" aria-labelledby="financial-heading">
        <div className="block-head">
          <h2 id="financial-heading">Financial summary</h2>
        </div>
        <div className="metrics">
          <div className="metric primary">
            <span className="metric-label">Total collected</span>
            <strong className="metric-value">{financial ? money(financial.totalCollected) : '—'}</strong>
          </div>
          <div className="metric">
            <span className="metric-label">Unpaid balance</span>
            <strong className="metric-value">{financial ? money(financial.unpaid) : '—'}</strong>
          </div>
          <div className="metric">
            <span className="metric-label">Overdue balance</span>
            <strong className="metric-value">{financial ? money(financial.overdue) : '—'}</strong>
          </div>
          <div className="metric">
            <span className="metric-label">Penalties collected</span>
            <strong className="metric-value">
              {financial
                ? financial.penaltyTrackingAvailable
                  ? money(financial.penaltiesCollected)
                  : 'Not tracked'
                : '—'}
            </strong>
          </div>
        </div>
        {financial && !financial.penaltyTrackingAvailable && (
          <p className="note">Penalty collections are not separately recorded in the current payment data.</p>
        )}
      </section>

      <div className="report-grid">
        <section className="card report-block" aria-labelledby="methods-heading">
          <div className="block-head">
            <h2 id="methods-heading">Collected by payment method</h2>
          </div>
          <table className="data-table">
            <thead>
              <tr><th scope="col">Method</th><th scope="col">Collected</th></tr>
            </thead>
            <tbody>
              {financial &&
                Object.entries(financial.breakdownByMethod).map(([method, total]) => (
                  <tr key={method}>
                    <th scope="row">{method.toUpperCase()}</th>
                    <td>{money(total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>

        <section className="card report-block" aria-labelledby="operations-heading">
          <div className="block-head">
            <h2 id="operations-heading">Operational counts</h2>
          </div>
          <table className="data-table">
            <tbody>
              {operations && (
                <>
                  <tr><th scope="row">Occupied units</th><td>{operations.occupiedUnits}</td></tr>
                  <tr><th scope="row">Vacant units</th><td>{operations.vacantUnits}</td></tr>
                  <tr><th scope="row">Active tenants</th><td>{operations.activeTenants}</td></tr>
                  <tr><th scope="row">Locked reservations</th><td>{operations.lockedReservations}</td></tr>
                </>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
