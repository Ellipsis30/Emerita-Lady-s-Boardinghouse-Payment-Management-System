import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { peso } from '../../lib/format.js';
import '../../styles/tenant/reservation.css';

const FEE = 500;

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

const DoorIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M4 21V4a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v17" />
    <path d="M2 21h20" />
    <circle cx="15" cy="12" r="0.6" />
  </svg>
);

const InfoIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

const CardIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="2" y="5" width="20" height="14" rx="2.5" />
    <line x1="2" y1="10" x2="22" y2="10" />
  </svg>
);

export default function Reservation() {
  const navigate = useNavigate();
  const showToast = useToast();

  const [units, setUnits] = useState(null);
  const [lease, setLease] = useState(null);
  const [leaseFailed, setLeaseFailed] = useState(false);
  const [unitId, setUnitId] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [noticeSent, setNoticeSent] = useState(false);

  useEffect(() => {
    let cancelled = false;

    apiFetch('/api/tenant/reservation/units')
      .then((data) => {
        if (!cancelled) setUnits(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setUnits([]);
      });

    apiFetch('/api/tenant/lease')
      .then((data) => {
        if (!cancelled) setLease(data && data.hasLease ? data : { hasLease: false });
      })
      .catch(() => {
        if (!cancelled) {
          setLease({ hasLease: false });
          setLeaseFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const isBoarding = Boolean(lease?.hasLease);
  const loading = units === null || lease === null;
  const selectedId = unitId || units?.[0]?._id || '';
  const selected = units?.find((u) => u._id === selectedId) || null;

  const payReservation = async () => {
    if (isBoarding || !selectedId || busy) return;
    setBusy('pay');
    setError('');
    try {
      const data = await apiFetch('/api/tenant/reservation', {
        method: 'POST',
        body: { unitId: selectedId, amount: FEE, method: 'qr' },
      });
      showToast('Room locked. Pay the ₱500 reservation fee to confirm it.');
      navigate(`/pay-now?type=reservation&ref=${encodeURIComponent(data.payment.referenceNumber)}`);
    } catch (err) {
      setError(err.message || 'Reservation failed.');
    } finally {
      setBusy('');
    }
  };

  const sendNotice = async () => {
    if (!isBoarding || busy || noticeSent) return;
    setBusy('notice');
    setError('');
    try {
      const data = await apiFetch('/api/tenant/reservation/reassign-notice', { method: 'POST' });
      setNoticeSent(true);
      showToast(data?.message || 'Reassignment notice sent to the landlady.');
    } catch (err) {
      setError(err.message || 'Could not send the notice.');
    } finally {
      setBusy('');
    }
  };

  const currentRoom = lease?.unit?.unitNumber;
  const statusLabel = leaseFailed ? 'Status unavailable' : isBoarding ? 'Boarding tenant' : 'New tenant';

  const banner = leaseFailed
    ? 'We could not check your tenancy status. Refresh the page and try again.'
    : isBoarding
      ? `You are already boarding${currentRoom ? ` in ${currentRoom}` : ''}. The ₱500 reservation fee is only for new tenants — send a reassignment notice instead.`
      : 'You are a new tenant. Pay the ₱500 reservation fee to lock a room. Reassignment notices are only for tenants who are already boarding.';

  const dueToday = isBoarding ? 0 : FEE;
  const canPay = !loading && !leaseFailed && !isBoarding && Boolean(selectedId) && !busy;
  const canNotice = !loading && !leaseFailed && isBoarding && !busy && !noticeSent;

  return (
    <div className="reservation-page">
      <header className="reservation-head">
        <div>
          <h1>Room Reservation</h1>
          <p>Lock a room before you move in, or ask for a room reassignment.</p>
        </div>
        <span className={`reservation-pill${isBoarding ? ' boarding' : ''}${leaseFailed ? ' failed' : ''}`}>
          <span className="reservation-pill-dot" />
          {statusLabel}
        </span>
      </header>

      <div className="reservation-banner" role="status">
        <span className="reservation-banner-icon"><InfoIcon /></span>
        <p>{banner}</p>
      </div>

      <div className="reservation-grid">
        <section className="reservation-card reservation-rooms" aria-labelledby="reservation-rooms-title">
          <div className="reservation-card-head">
            <span className="reservation-icon"><HomeIcon /></span>
            <div>
              <h2 id="reservation-rooms-title">Available rooms</h2>
              <p>
                {units === null
                  ? 'Loading rooms…'
                  : `${units.length} room${units.length === 1 ? '' : 's'} open`}
              </p>
            </div>
          </div>

          <div className="reservation-room-list">
            {units === null && <p className="reservation-state">Loading available rooms…</p>}

            {units?.length === 0 && (
              <div className="reservation-state reservation-state-empty">
                <span className="reservation-empty-icon"><DoorIcon /></span>
                <strong>No rooms available right now</strong>
                <p>Please check back later or ask the landlady about incoming vacancies.</p>
              </div>
            )}

            {units?.map((unit) => (
              <button
                type="button"
                key={unit._id}
                className={`reservation-room${unit._id === selectedId ? ' selected' : ''}`}
                aria-pressed={unit._id === selectedId}
                onClick={() => setUnitId(unit._id)}
              >
                <span className="reservation-room-icon"><DoorIcon /></span>
                <span className="reservation-room-main">
                  <span className="reservation-room-name">{unit.unitNumber}</span>
                  <span className="reservation-room-meta">
                    {unit.roomType || 'Single'} · Floor {unit.floor || 1} · {unit.capacity || 1} occupant
                    {(unit.capacity || 1) === 1 ? '' : 's'}
                  </span>
                </span>
                <span className="reservation-room-rent">
                  {peso(unit.monthlyRent)}
                  <small>/mo</small>
                </span>
              </button>
            ))}
          </div>

          <p className="reservation-rooms-note">
            Only open rooms are listed. A room disappears from this list once it is reserved.
          </p>
        </section>

        <div className="reservation-side">
          <section className="reservation-card reservation-desc" aria-labelledby="reservation-desc-title">
            <div className="reservation-card-head">
              <span className="reservation-icon"><InfoIcon /></span>
              <div>
                <h2 id="reservation-desc-title">Room details</h2>
                <p>{selected ? selected.unitNumber : 'Select a room'}</p>
              </div>
            </div>

            {selected ? (
              <>
                <dl className="reservation-rows">
                  <div>
                    <dt>Room type</dt>
                    <dd>{selected.roomType || 'Single'}</dd>
                  </div>
                  <div>
                    <dt>Floor</dt>
                    <dd>{selected.floor || 1}</dd>
                  </div>
                  <div>
                    <dt>Capacity</dt>
                    <dd>
                      {selected.capacity || 1} occupant{(selected.capacity || 1) === 1 ? '' : 's'}
                    </dd>
                  </div>
                </dl>
                <p className="reservation-desc-text">
                  {selected.description?.trim() || 'No extra description for this room yet.'}
                </p>
              </>
            ) : (
              <p className="reservation-state">Pick a room on the left to see its details.</p>
            )}
          </section>

          <section className="reservation-card reservation-price" aria-labelledby="reservation-price-title">
            <div className="reservation-card-head">
              <span className="reservation-icon"><CardIcon /></span>
              <div>
                <h2 id="reservation-price-title">Price &amp; reservation fee</h2>
                <p>What you pay to lock the room.</p>
              </div>
            </div>

            <dl className="reservation-rows">
              <div>
                <dt>Monthly rent</dt>
                <dd>{selected ? peso(selected.monthlyRent) : '—'}</dd>
              </div>
              <div>
                <dt>Reservation fee</dt>
                <dd>{isBoarding ? 'Waived — already boarding' : peso(FEE)}</dd>
              </div>
              <div className="reservation-total">
                <dt>Due today</dt>
                <dd>{peso(dueToday)}</dd>
              </div>
            </dl>

            <p className="reservation-note">
              {isBoarding
                ? 'No fee is charged. This only sends a notice to the landlady.'
                : 'The reservation fee is paid once to lock your room.'}
            </p>

            <div className="reservation-actions">
              <button
                type="button"
                className="reservation-btn primary"
                onClick={payReservation}
                disabled={!canPay}
              >
                {busy === 'pay' ? 'Locking room…' : 'Pay reservation fee'}
              </button>
              <button
                type="button"
                className="reservation-btn ghost"
                onClick={sendNotice}
                disabled={!canNotice}
              >
                {noticeSent ? 'Notice sent' : busy === 'notice' ? 'Sending…' : 'Send reassignment notice'}
              </button>
            </div>

            {error && (
              <p className="reservation-error" role="alert">{error}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
