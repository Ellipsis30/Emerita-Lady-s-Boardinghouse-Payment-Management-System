import { useCallback, useEffect, useState } from 'react';
import { apiFetch, getAdminToken } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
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

  const exportCsv = async () => {
    try {
      const params = new URLSearchParams({ from, to });
      const res = await fetch(`/api/landlady/reports/export.csv?${params}`, {
        headers: { Authorization: `Bearer ${getAdminToken() || ''}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Could not export the report.');
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'landlady-report.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showAlert(err.message || 'Unable to export the report.');
    }
  };

  const exportPdf = () => window.print();

  const financial = report?.financial;
  const operations = report?.operations;

  return (
    <div className="admin-reports">
      {alert && <div className="alert" role="alert">{alert.message}</div>}

      <div className="page-heading">
        <div>
          <h1>Financial and operational reports</h1>
          <p className="subheading">
            {report ? `${report.period.from} to ${report.period.to}` : 'Select a reporting period.'}
          </p>
        </div>
        <div className="page-actions">
          <button className="btn secondary" type="button" onClick={exportCsv}>Export CSV</button>
          <button className="btn secondary" type="button" onClick={exportPdf}>Export PDF</button>
        </div>
      </div>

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

      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          loadReport();
        }}
      >
        <div>
          <label htmlFor="from-date">From</label>
          <input id="from-date" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="to-date">To</label>
          <input id="to-date" type="date" required value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button className="btn" type="submit" disabled={running}>
          {running ? 'Running…' : 'Run report'}
        </button>
      </form>

      <section className="section" aria-labelledby="financial-heading">
        <h2 id="financial-heading">Financial summary</h2>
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

      <div className="content-grid section">
        <section aria-labelledby="methods-heading">
          <h2 id="methods-heading">Collected by payment method</h2>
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

        <section aria-labelledby="operations-heading">
          <h2 id="operations-heading">Operational counts</h2>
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
