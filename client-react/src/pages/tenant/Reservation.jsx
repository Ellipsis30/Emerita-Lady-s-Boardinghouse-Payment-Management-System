import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

const FEE = 500;

export default function Reservation() {
  const navigate = useNavigate();
  const showToast = useToast();

  const [units, setUnits] = useState(null);
  const [unitId, setUnitId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null); // { ok, message }
  const [locked, setLocked] = useState(null); // { referenceNumber }
  const payViewRef = useRef(null);

  const loadUnits = () =>
    apiFetch('/api/tenant/reservation/units')
      .then((data) => setUnits(Array.isArray(data) ? data : []))
      .catch(() => setUnits([]));

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/tenant/reservation/units')
      .then((data) => {
        if (!cancelled) setUnits(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setUnits([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async () => {
    if (!unitId) {
      showToast('Please select a unit to reserve.');
      return;
    }

    setSubmitting(true);
    setResult(null);
    try {
      const data = await apiFetch('/api/tenant/reservation', {
        method: 'POST',
        body: { unitId, amount: FEE, method: 'qr' },
      });
      setResult({ ok: true, message: data.message });
      showToast('✓ Unit locked! Pay via GCash/Maya and upload your receipt.');
      setLocked({ referenceNumber: data.payment?.referenceNumber });
      loadUnits();
      setTimeout(() => payViewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0);
    } catch (err) {
      setResult({ ok: false, message: err.message || 'Reservation failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const noUnits = units !== null && units.length === 0;
  const selectValue = units === null ? '' : noUnits ? '' : unitId || units[0]?._id || '';

  return (
    <div className="page-card" style={{ maxWidth: 760 }}>
      <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)', marginBottom: 4 }}>
        Reserve &amp; Lock a Room
      </h1>
      <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 20 }}>
        Submit a reservation fee to securely lock a boarding room prior to tenancy
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label className="profile-label" htmlFor="reserve-room-select">Select Available Unit</label>
            <select
              id="reserve-room-select"
              className="profile-input"
              value={selectValue}
              onChange={(e) => setUnitId(e.target.value)}
              disabled={units === null || noUnits}
            >
              {units === null && <option value="">Loading available units…</option>}
              {noUnits && <option value="">No units available</option>}
              {units?.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.unitNumber} - {u.roomType} (₱{Number(u.monthlyRent).toLocaleString()}/mo)
                </option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label className="profile-label" htmlFor="reserve-amount-input">Reservation Fee (Locked by Admin)</label>
            <input
              type="text"
              id="reserve-amount-input"
              className="profile-input"
              value="PHP 500.00"
              readOnly
              disabled
            />
          </div>
        </div>

        <button
          id="btn-submit-reservation"
          className="btn-primary"
          onClick={submit}
          disabled={submitting || units === null || noUnits}
        >
          {submitting ? 'Locking Unit…' : '🔒 Lock Unit & Submit Reservation Fee'}
        </button>

        {result && (
          <div
            id="reservation-status-msg"
            style={{
              padding: '12px 16px',
              borderRadius: 8,
              fontSize: 13,
              background: result.ok ? '#ecfdf5' : '#fef2f2',
              color: result.ok ? '#065f46' : '#991b1b',
              border: `1px solid ${result.ok ? '#a7f3d0' : '#fecaca'}`,
            }}
          >
            {result.ok ? <><strong>✓ Unit Locked!</strong> {result.message}</> : result.message}
          </div>
        )}

        {locked && (
          <div
            id="reservation-payment-view"
            ref={payViewRef}
            style={{
              marginTop: 14,
              padding: 20,
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: 12,
              textAlign: 'center',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '4px 14px', borderRadius: 20, fontSize: 12, fontWeight: 700, marginBottom: 14 }}>
              <span>✓ Unit Locked</span> • <span>Pending Reservation Payment</span>
            </div>

            <div style={{ fontSize: 15, color: 'var(--text)', fontWeight: 700, marginBottom: 4 }}>
              Pay with GCash / Maya
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>
              Scan the landlady's uploaded QR in Pay Now, then upload your payment receipt.
            </div>

            <div id="reservation-ref-display" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>
              REF: {locked.referenceNumber}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              Reservation Fee: <strong style={{ color: '#059669', fontWeight: 800 }}>PHP 500.00</strong>
            </div>

            <div style={{ marginTop: 16 }}>
              <button
                type="button"
                id="btn-go-pay-now"
                className="btn-primary"
                style={{ background: '#005ce6', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 24px', borderRadius: 8, fontSize: 14, fontWeight: 700, width: 'auto' }}
                onClick={() => navigate(`/pay-now?type=reservation&ref=${encodeURIComponent(locked.referenceNumber)}`)}
              >
                <span>Go to Pay Now →</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
