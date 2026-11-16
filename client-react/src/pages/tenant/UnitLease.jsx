import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { fmtDate, peso } from '../../lib/format.js';

export default function UnitLease() {
  const [lease, setLease] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/tenant/lease')
      .then((data) => {
        if (!cancelled) setLease(data && data.hasLease ? data : { hasLease: false });
      })
      .catch(() => {
        if (!cancelled) setLease({ hasLease: false, failed: true });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unit = lease?.unit;
  const stay = lease?.stayDates;
  const params = lease?.parameters;

  const unitText = loading ? 'Loading…' : !lease?.hasLease ? (lease?.failed ? 'Could not load lease' : 'No active lease') : `${unit?.unitNumber} (${unit?.roomType || 'Standard'})`;
  const floorText = loading ? '—' : unit ? `Floor ${unit.floor || 1} • ${unit.capacity || 1} Occupant(s)` : '—';
  const datesText = stay ? `${fmtDate(stay.startDate)} – ${fmtDate(stay.endDate)}` : '—';
  const daysText = stay?.daysRemaining != null ? `${stay.daysRemaining} days remaining` : '—';
  const rateText = params ? `${peso(params.monthlyRent)} / mo • Deposit: ${peso(params.deposit || 0)}` : '—';

  return (
    <div className="page-card" style={{ maxWidth: 760 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>Assigned Unit &amp; Contract Stay</h1>
        <span className="badge paid">Active Lease</span>
      </div>
      <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 20 }}>
        Assigned room specifications, stay dates, and active contract parameters
      </p>

      <div>
        <div className="billing-row">
          <span className="billing-label">Assigned Room / Unit</span>
          <span className="billing-val" style={{ fontWeight: 700 }}>{unitText}</span>
        </div>
        <div className="billing-row">
          <span className="billing-label">Floor &amp; Capacity</span>
          <span className="billing-val">{floorText}</span>
        </div>
        <div className="billing-row">
          <span className="billing-label">Contract Period</span>
          <span className="billing-val">{datesText}</span>
        </div>
        <div className="billing-row">
          <span className="billing-label">Days Remaining</span>
          <span className="billing-val" style={{ color: 'var(--indigo)', fontWeight: 700 }}>{daysText}</span>
        </div>
        <div className="billing-row">
          <span className="billing-label">Monthly Rate / Deposit</span>
          <span className="billing-val">{rateText}</span>
        </div>
        <div className="billing-row" style={{ borderBottom: 'none' }}>
          <span className="billing-label">Terms &amp; Rules</span>
          <span className="billing-val" style={{ fontSize: 12, color: 'var(--muted)', maxWidth: 360, textAlign: 'right' }}>
            {params?.terms || '—'}
          </span>
        </div>
      </div>
    </div>
  );
}
