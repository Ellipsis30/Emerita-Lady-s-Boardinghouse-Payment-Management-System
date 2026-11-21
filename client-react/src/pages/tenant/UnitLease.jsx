import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import useExportDownload from '../../lib/useExportDownload.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { fmtDate, peso } from '../../lib/format.js';
import '../../styles/tenant/lease.css';

const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

const HomeIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1v-9.5z" />
  </svg>
);

const CalendarIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="3" y="5" width="18" height="16" rx="2.5" />
    <path d="M8 3v4M16 3v4M3 10h18" />
  </svg>
);

const FileIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M4 19h16" />
  </svg>
);

const DAY = 1000 * 60 * 60 * 24;

// How far through the contract we are, for the thin progress track.
const contractProgress = (start, end) => {
  const from = start ? new Date(start).getTime() : NaN;
  const to = end ? new Date(end).getTime() : NaN;
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return null;
  return Math.min(100, Math.max(0, Math.round(((Date.now() - from) / (to - from)) * 100)));
};

const leaseLength = (start, end) => {
  const from = start ? new Date(start).getTime() : NaN;
  const to = end ? new Date(end).getTime() : NaN;
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return null;
  const months = Math.round((to - from) / (DAY * 30.44));
  return months >= 1 ? `${months} month${months === 1 ? '' : 's'}` : `${Math.ceil((to - from) / DAY)} days`;
};

export default function UnitLease() {
  const { tenantUser } = useAuth();
  const [lease, setLease] = useState(null);
  const [loading, setLoading] = useState(true);
  const { busyKey, error: exportError, blocked, run } = useExportDownload();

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
  const hasLease = Boolean(lease?.hasLease);

  const monthlyRent = params?.monthlyRent ?? unit?.monthlyRent ?? 0;
  const deposit = params?.deposit ?? 0;
  const terms = params?.terms?.trim();
  const progress = contractProgress(stay?.startDate, stay?.endDate);
  const length = leaseLength(stay?.startDate, stay?.endDate);

  const statusLabel = lease?.status === 'pending' ? 'Pending lease' : 'Active lease';

  return (
    <div className="lease-page">
      <div className="lease-print-head" aria-hidden="true">
        <strong>Emerita Ladies' Boarding House</strong>
        <span>Tenant Lease Contract</span>
        <span>
          {tenantUser?.name ? `Tenant: ${tenantUser.name} · ` : ''}
          Printed {new Date().toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })}
        </span>
      </div>

      <header className="lease-head">
        <div>
          <h1>Unit &amp; Lease</h1>
          <p>Your room, contract period, and the terms that apply to your stay.</p>
        </div>
        {hasLease && (
          <div className="lease-head-actions">
            <span className={`lease-status${lease?.status === 'pending' ? ' pending' : ''}`}>
              <span className="lease-status-dot" />
              {statusLabel}
            </span>
          </div>
        )}
      </header>

      {loading && (
        <section className="lease-card lease-loading" aria-live="polite">
          <p>Loading your unit and lease…</p>
        </section>
      )}

      {!loading && !hasLease && (
        <section className="lease-empty">
          <span className="lease-empty-icon"><HomeIcon /></span>
          <h2>{lease?.failed ? 'Could not load your lease' : 'No active lease yet'}</h2>
          <p>
            {lease?.failed
              ? 'Please refresh the page and try again.'
              : 'Once the landlady assigns your room, your unit and contract will appear here.'}
          </p>
        </section>
      )}

      {!loading && hasLease && (
        <>
          <section className="lease-hero" aria-label="Lease summary">
            <div className="lease-hero-main">
              <span className="lease-hero-label">Assigned unit</span>
              <strong className="lease-hero-unit">{unit?.unitNumber || '—'}</strong>
              <span className="lease-hero-sub">
                {unit?.roomType || 'Standard room'}
                {unit?.floor ? ` · Floor ${unit.floor}` : ''}
                {unit?.capacity ? ` · ${unit.capacity} occupant${unit.capacity === 1 ? '' : 's'}` : ''}
              </span>
            </div>

            <div className="lease-hero-stats">
              <div>
                <span className="lease-hero-label">Monthly rent</span>
                <strong>{peso(monthlyRent)}</strong>
              </div>
              <div>
                <span className="lease-hero-label">Deposit</span>
                <strong>{peso(deposit)}</strong>
              </div>
              <div>
                <span className="lease-hero-label">Days remaining</span>
                <strong className="lease-hero-days">{stay?.daysRemaining ?? '—'}</strong>
              </div>
            </div>
          </section>

          <div className="lease-grid">
            <section className="lease-card" aria-labelledby="lease-period-title">
              <div className="lease-card-head">
                <span className="lease-icon"><CalendarIcon /></span>
                <div>
                  <h2 id="lease-period-title">Contract period</h2>
                  <p>When your tenancy starts and ends.</p>
                </div>
              </div>

              <dl className="lease-rows">
                <div>
                  <dt>Start date</dt>
                  <dd>{stay?.startDate ? fmtDate(stay.startDate) : '—'}</dd>
                </div>
                <div>
                  <dt>End date</dt>
                  <dd>{stay?.endDate ? fmtDate(stay.endDate) : '—'}</dd>
                </div>
                <div>
                  <dt>Contract length</dt>
                  <dd>{length || '—'}</dd>
                </div>
                <div>
                  <dt>Days remaining</dt>
                  <dd className="lease-accent">{stay?.daysRemaining != null ? `${stay.daysRemaining} days` : '—'}</dd>
                </div>
              </dl>

              {progress != null && (
                <div className="lease-progress" aria-hidden="true">
                  <div className="lease-progress-track"><span style={{ width: `${progress}%` }} /></div>
                  <div className="lease-progress-labels">
                    <span>{fmtDate(stay.startDate)}</span>
                    <span>{fmtDate(stay.endDate)}</span>
                  </div>
                </div>
              )}
            </section>

            <section className="lease-card" aria-labelledby="lease-room-title">
              <div className="lease-card-head">
                <span className="lease-icon"><HomeIcon /></span>
                <div>
                  <h2 id="lease-room-title">Room details</h2>
                  <p>The unit assigned to you.</p>
                </div>
              </div>

              <dl className="lease-rows">
                <div>
                  <dt>Unit number</dt>
                  <dd>{unit?.unitNumber || '—'}</dd>
                </div>
                <div>
                  <dt>Room type</dt>
                  <dd>{unit?.roomType || 'Standard'}</dd>
                </div>
                <div>
                  <dt>Floor</dt>
                  <dd>{unit?.floor || '—'}</dd>
                </div>
                <div>
                  <dt>Capacity</dt>
                  <dd>{unit?.capacity ? `${unit.capacity} occupant${unit.capacity === 1 ? '' : 's'}` : '—'}</dd>
                </div>
              </dl>

              {unit?.description && <p className="lease-room-note">{unit.description}</p>}
            </section>
          </div>

          <section className="lease-card lease-terms" aria-labelledby="lease-terms-title">
            <div className="lease-card-head lease-terms-head">
              <span className="lease-icon"><FileIcon /></span>
              <div>
                <h2 id="lease-terms-title">Terms &amp; Conditions</h2>
                <p>The tenancy agreement that applies to your stay.</p>
              </div>
              <button
                type="button"
                className="lease-download lease-terms-download"
                onClick={() => run('/api/tenant/lease/export/pdf', 'lease')}
                disabled={blocked || Boolean(busyKey)}
              >
                <DownloadIcon />
                {busyKey ? 'Generating…' : 'Download contract'}
              </button>
            </div>
            {exportError && (
              <p role="alert" style={{ color: '#b91c1c', fontSize: 12, margin: '0 0 8px' }}>{exportError}</p>
            )}
            <p className="lease-terms-text">
              {terms || 'Standard boarding house rules apply. Please ask the landlady for a copy of the full agreement.'}
            </p>
            <p className="lease-terms-note">
              Keep a copy of this contract for your records. The downloaded PDF includes your unit, contract
              period, rent, and these terms.
            </p>
          </section>

          <div className="lease-signatures" aria-hidden="true">
            <div>
              <span className="lease-sign-line" />
              <span>Tenant signature</span>
            </div>
            <div>
              <span className="lease-sign-line" />
              <span>Landlady signature</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
