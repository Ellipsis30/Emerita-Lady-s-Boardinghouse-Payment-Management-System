import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

const DEFAULT_TYPES = {
  rent: { label: 'Monthly Rent Payment', amount: 1800 },
  reservation: { label: 'Room Reservation Fee', amount: 500 },
};

const isPhoneNumber = (val) => {
  if (!val) return false;
  const d = String(val).replace(/\D/g, '');
  return /^09\d{9}$/.test(d) || /^9\d{9}$/.test(d) || /^639\d{9}$/.test(d) || /^0639\d{9}$/.test(d) || /^0[2-8]\d{7,8}$/.test(d);
};

const extractReferenceFromRaw = (rawText) => {
  if (!rawText || typeof rawText !== 'string') return null;

  // Pre-scrub sender/recipient mobile phone numbers so they never get captured
  const scrubbed = rawText
    .replace(/(?:sent\s+to|transferred\s+to|transfer\s+to|paid\s+to|mobile|phone|contact|user|account|recipient|sender)\s*(?:no|num(?:ber)?)?\.?\s*[:.-]?\s*(?:\+?63|0)?9\d{2}[\s.-]?\d{3,4}[\s.-]?\d{4}/gi, ' ')
    .replace(/(?:\+?63|0)?9\d{2}[\s.-]\d{3,4}[\s.-]\d{4}\b/g, ' ')
    .replace(/\b(?:\+?63|0)?9\d{9}\b/g, ' ');

  const normalized = scrubbed.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  const singleLine = normalized.replace(/\n+/g, ' ');

  let referenceNumber = null;

  // Comprehensive label prefix:
  // Matches: Ref, Reference, Claim Ref, Claim Reference, Trans, Transaction, Txn,
  // Confirmation, InstaPay Ref, InstaPay Trace, Trace, RRN, Sequence, Seq, Approval, Receipt, Order
  // Followed by optional: No, ID, 1D, lD, Number, Num, #, Code, Ref, etc.
  // Also skips in-between OCR artifacts like 'Copy', 'Tap to copy', '[ ]', etc.
  const labelPrefix = /(?:^|\b)(?:(?:claim\s+)?ref(?:erence)?(?:\.|\b)|trans(?:action)?|txn|confirmation|instapay(?:\s*(?:ref|trace|no))?|trace|rrn|sequence|seq|approval|receipt)\s*(?:id|1d|ld|no|#|code|num(?:ber)?|ref)?\.?(?:\s*(?:copy|tap\s+to\s+copy|\[.*?\]|[口ど]))?[\s.:#-]+/i;

  const regexGlobal = new RegExp(labelPrefix.source, 'gi');
  let match;
  while ((match = regexGlobal.exec(singleLine)) !== null) {
    const afterLabel = singleLine.substring(match.index + match[0].length).trim();

    // 1. UUID (36 chars: 8-4-4-4-12 hex string, common in Maya)
    const uuidM = afterLabel.match(/^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/i);
    if (uuidM) {
      referenceNumber = uuidM[1];
      break;
    }

    // 2. Hyphenated alphanumeric or numeric (e.g. PAY-20261020-2F9E14, 9A3B-4C5D-6E7F, 1234-5678-9012, TRX-12345)
    const hyphenM = afterLabel.match(/^([A-Za-z0-9]{2,8}(?:-[A-Za-z0-9]{2,8}){1,5})/i);
    if (hyphenM) {
      const cand = hyphenM[1];
      const digitsOnly = cand.replace(/\D/g, '');
      if (!isPhoneNumber(digitsOnly)) {
        referenceNumber = cand;
        break;
      }
    }

    // 3. Spaced numeric chunks (e.g. GCash/Maya 0021 547 896321, 1002 9384 8192)
    const spacedNumM = afterLabel.match(/^(\d{3,6}(?:\s+\d{3,6}){1,3})(?=\s+[A-Za-z]|\s*$|\s*[:.-])/);
    if (spacedNumM) {
      const cand = spacedNumM[1].replace(/\s+/g, '');
      if (cand.length >= 6 && !isPhoneNumber(cand)) {
        referenceNumber = cand;
        break;
      }
    }

    // 4. Spaced alphanumeric chunks (e.g. 9A3B 4C5D 6E7F)
    const spacedAlphaM = afterLabel.match(/^([A-Za-z0-9]{3,6}(?:\s+[A-Za-z0-9]{3,6}){1,3})(?=\s+(?:amount|total|paid|date|status|php|₱)|\s*$)/i);
    if (spacedAlphaM) {
      const cand = spacedAlphaM[1].replace(/\s+/g, '');
      if (cand.length >= 6 && /[A-Za-z]/.test(cand) && /[0-9]/.test(cand) && !isPhoneNumber(cand)) {
        referenceNumber = cand;
        break;
      }
    }

    // 5. Continuous single token (alphanumeric or numeric, 6-36 chars)
    const tokenM = afterLabel.match(/^([A-Za-z0-9-]{6,36})/);
    if (tokenM) {
      const cand = tokenM[1].trim();
      if (!isPhoneNumber(cand) && !/^(amount|details|payment|success|emerita|boardinghouse|express|receipt|status|pending|successful)$/i.test(cand)) {
        referenceNumber = cand;
        break;
      }
    }
  }

  // Fallbacks: Unlabeled Standalone Patterns
  if (!referenceNumber) {
    const uuidStandalone = singleLine.match(/\b([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\b/i);
    if (uuidStandalone) referenceNumber = uuidStandalone[1];
  }

  if (!referenceNumber) {
    const payM = singleLine.match(/\b(PAY-\d{8}-[A-Za-z0-9]{6})\b/i);
    if (payM) referenceNumber = payM[1];
  }

  if (!referenceNumber) {
    const caM = singleLine.match(/\b(CA\d{10,14}[A-Za-z0-9]?)\b/i);
    if (caM) referenceNumber = caM[1];
  }

  if (!referenceNumber) {
    const gcashM = singleLine.match(/\b(\d{4}\s+\d{3}\s+\d{6})\b/) || singleLine.match(/\b(\d{4}\s+\d{4}\s+\d{5})\b/) || singleLine.match(/\b(\d{13})\b/);
    if (gcashM) {
      const cand = gcashM[1].replace(/\s+/g, '');
      if (!isPhoneNumber(cand)) referenceNumber = cand;
    }
  }

  return referenceNumber;
};

const pesoFull = (amount) => `₱${Number(amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;
const pdfThumb =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="%23b91c1c" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><text x="7" y="17" font-size="6" font-family="sans-serif" font-weight="bold" fill="%23b91c1c">PDF</text></svg>';

const feedbackStyle = (tone) => ({
  display: 'block',
  padding: '12px 14px',
  borderRadius: 7,
  fontSize: 13,
  background: tone === 'ok' ? '#ecfdf5' : '#fef2f2',
  color: tone === 'ok' ? '#065f46' : '#991b1b',
  border: `1px solid ${tone === 'ok' ? '#a7f3d0' : '#fecaca'}`,
});

export default function PayNow() {
  const navigate = useNavigate();
  const showToast = useToast();
  const [searchParams] = useSearchParams();

  const [payMethod, setPayMethod] = useState('qr');
  const [qrSource, setQrSource] = useState('gcash');
  const [type, setType] = useState(() => (searchParams.get('type') === 'reservation' ? 'reservation' : 'rent'));
  const [types, setTypes] = useState(DEFAULT_TYPES);
  const [settings, setSettings] = useState(null);
  const [statement, setStatement] = useState(null);

  const [reference, setReference] = useState(searchParams.get('ref') || '');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileError, setFileError] = useState('');
  const [refError, setRefError] = useState('');
  const [feedback, setFeedback] = useState(null); // { tone, node }
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [dragover, setDragover] = useState(false);

  const [ocrBadge, setOcrBadge] = useState(null); // { tone: 'ok'|'warn'|'info', message: string }
  const [ocrScanning, setOcrScanning] = useState(false);

  const [cashRemarks, setCashRemarks] = useState('');
  const [cashFeedback, setCashFeedback] = useState(null);
  const [cashBusy, setCashBusy] = useState(false);

  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [stripeFeedback, setStripeFeedback] = useState('');
  const [stripeBusy, setStripeBusy] = useState(false);

  const inputRef = useRef(null);

  // ── Initial data ──
  useEffect(() => {
    let cancelled = false;

    apiFetch('/api/tenant/digital-payment/types')
      .then((data) => {
        if (!cancelled && data?.paymentTypes) setTypes((prev) => ({ ...prev, ...data.paymentTypes }));
      })
      .catch(() => {});

    apiFetch('/api/tenant/statement')
      .then((data) => {
        if (!cancelled) setStatement(data);
      })
      .catch(() => {});

    apiFetch('/api/tenant/payment/qr/landlady-settings')
      .then((data) => {
        if (!cancelled && data?.settings) setSettings(data.settings);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // ── Stripe return: confirm the session, then show the dashboard toast ──
  useEffect(() => {
    const status = searchParams.get('stripe_status');
    const ref = searchParams.get('ref') || '';
    const sessionId = searchParams.get('session_id');

    if (status === 'success' && ref) {
      showToast('Verifying card payment with Stripe…');
      apiFetch('/api/tenant/stripe/confirm-payment', {
        method: 'POST',
        body: { referenceNumber: ref, sessionId },
      })
        .then(() => {
          showToast('🎉 Card payment approved! Bill marked as PAID.', 5000);
          navigate(`/dashboard?payment=success&ref=${encodeURIComponent(ref)}`, { replace: true });
        })
        .catch((err) => showToast(err.message || 'Payment confirmation failed.'));
    } else if (status === 'cancelled') {
      showToast('Stripe card checkout was cancelled.');
      navigate('/pay-now', { replace: true });
    }
  }, [searchParams, navigate, showToast]);

  // ── Stripe gateway status when the card tab is opened ──
  useEffect(() => {
    if (payMethod !== 'stripe') return;
    let cancelled = false;
    apiFetch('/api/tenant/stripe/config')
      .then((data) => {
        if (cancelled) return;
        const enabled = data?.enabled !== false;
        setStripeEnabled(enabled);
        setStripeFeedback(
          enabled ? '' : '⚠️ Card payments temporarily disabled. The landlady administrator has switched off the Stripe gateway.'
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [payMethod]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const chooseFile = (chosen) => {
    if (!chosen) return;
    const valid = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
    if (!valid.includes(chosen.type) && !chosen.name.match(/\.(jpg|jpeg|png|pdf)$/i)) {
      setFileError('Invalid file type. Please upload a JPG, PNG, or PDF receipt.');
      return;
    }
    if (chosen.size > 5 * 1024 * 1024) {
      setFileError(`File size exceeds 5 MB limit (${(chosen.size / (1024 * 1024)).toFixed(1)} MB). Please select a smaller file.`);
      return;
    }

    setFileError('');
    setOcrBadge(null);
    setFile(chosen);
    setPreviewUrl(chosen.type.startsWith('image/') ? URL.createObjectURL(chosen) : pdfThumb);

    // OCR auto-fill is optional: a failed scan must not block the upload.
    if (chosen.type.startsWith('image/')) {
      setOcrScanning(true);
      const form = new FormData();
      form.append('receipt', chosen);
      apiFetch('/api/tenant/digital-payment/ocr-preview', { method: 'POST', body: form })
        .then((scan) => {
          // Resolve best reference: check if backend reference is valid (and not a phone number),
          // otherwise extract directly from the OCR rawText (supports mixed alphanumeric IDs like 9A3B-4C5D-6E7F, PAY-..., etc.)
          let bestRef = scan?.referenceNumber;
          if (!bestRef || isPhoneNumber(bestRef)) {
            bestRef = extractReferenceFromRaw(scan?.rawText);
          }

          if (bestRef && !isPhoneNumber(bestRef)) {
            setReference(bestRef);
            setRefError('');
            setOcrBadge({
              tone: 'ok',
              message: `Reference No. "${bestRef}" auto-read from receipt.${
                scan?.amount ? ` Detected amount: ${pesoFull(scan.amount)}.` : ''
              } You may edit this if needed.`,
            });
          } else if (scan?.referenceNumber && isPhoneNumber(scan.referenceNumber)) {
            setOcrBadge({
              tone: 'info',
              message: 'Detected sender/recipient mobile number instead of reference number. Please type your reference number below.',
            });
          } else if (scan?.reason || scan?.error) {
            setOcrBadge({
              tone: 'warn',
              message: scan.reason || scan.error || 'Could not scan image automatically.',
            });
          } else {
            setOcrBadge({
              tone: 'info',
              message: 'No reference number detected in this screenshot. Please type your reference number below.',
            });
          }
        })
        .catch(() => {
          setOcrBadge({
            tone: 'info',
            message: 'Could not auto-read receipt. Please type your reference number below.',
          });
        })
        .finally(() => setOcrScanning(false));
    }
  };

  const removeFile = () => {
    setFile(null);
    setPreviewUrl('');
    setOcrBadge(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const submitProof = async () => {
    let hasError = false;
    if (!file) {
      setFileError('Please attach your payment receipt proof (JPG, PNG, or PDF).');
      hasError = true;
    } else {
      setFileError('');
    }
    if (!reference.trim()) {
      setRefError('Transaction reference number is required.');
      hasError = true;
    } else {
      setRefError('');
    }
    if (hasError) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append('type', type);
      form.append('referenceNumber', reference.trim());
      form.append('method', 'qr');
      form.append('receipt', file);
      if (statement?.billingId) form.append('billingId', statement.billingId);

      const data = await apiFetch('/api/tenant/digital-payment', { method: 'POST', body: form });

      setFeedback({
        tone: 'ok',
        node: (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <span style={{ fontSize: 24 }}>🎉</span>
              <div>
                <strong style={{ fontSize: 14 }}>Transaction Completed &amp; Proof Submitted!</strong>
                <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.4 }}>
                  {data.message || 'Your receipt has been submitted for Landlady verification.'}
                </div>
                <div style={{ marginTop: 6, fontSize: 11, color: '#047857' }}>
                  Status: <strong>Pending Verification</strong> · Reference: <strong>{data.payment?.referenceNumber || reference}</strong>
                </div>
                {data.storage?.mode === 'cloudinary' && (
                  <div style={{ marginTop: 4, fontSize: 11, color: '#047857' }}>☁️ Receipt uploaded to <strong>Cloudinary</strong> cloud storage.</div>
                )}
                {data.ocr?.extracted && data.ocr?.referenceNumber && (
                  <div style={{ marginTop: 4, fontSize: 11, color: '#1d4ed8' }}>
                    🔍 Reference number <strong>{data.ocr.referenceNumber}</strong> was automatically extracted from your receipt screenshot via OCR.
                  </div>
                )}
              </div>
            </div>
            <div style={{ marginTop: 14, textAlign: 'right' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '6px 16px', fontSize: 12, background: '#059669', border: 'none' }}
                onClick={() => navigate('/dashboard')}
              >
                ✓ Done (Back to Dashboard)
              </button>
            </div>
          </>
        ),
      });
      showToast('✓ Payment proof submitted! Transaction completed.');
      removeFile();
      setReference('');
      setSubmitted(true);

      apiFetch('/api/tenant/statement').then(setStatement).catch(() => {});
    } catch (err) {
      setFeedback({ tone: 'err', node: err.message || 'Payment submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const submitCash = async () => {
    const amount = statement?.totalDue;
    if (amount == null) {
      setCashFeedback({ tone: 'err', node: 'No billing statement to pay. Please refresh and try again.' });
      return;
    }

    setCashBusy(true);
    setCashFeedback(null);
    try {
      const data = await apiFetch('/api/tenant/cash-notice', {
        method: 'POST',
        body: { amount, billingId: statement?.billingId || undefined, remarks: cashRemarks.trim(), method: 'cash' },
      });
      setCashFeedback({
        tone: 'ok',
        node: (
          <>
            <strong>✓ Cash Notice Submitted!</strong> {data.message || 'The landlady has been notified.'}
            <br />
            <small>Reference: <strong>{data.referenceNumber || 'Pending'}</strong> · Status: Pending Approval</small>
          </>
        ),
      });
      showToast('✓ Cash notice submitted.');
    } catch (err) {
      setCashFeedback({ tone: 'err', node: err.message || 'Failed to submit cash notice.' });
    } finally {
      setCashBusy(false);
    }
  };

  const startStripe = async () => {
    const billingId = type === 'rent' && statement?.billingId ? statement.billingId : undefined;
    setStripeBusy(true);
    setStripeFeedback('');
    try {
      const data = await apiFetch('/api/tenant/stripe/create-checkout-session', {
        method: 'POST',
        body: { type, billingId },
      });
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setStripeFeedback('Card checkout is unavailable. Please pay via GCash/Maya and upload your receipt.');
    } catch (err) {
      setStripeFeedback(err.message || 'Error initiating Stripe checkout.');
    } finally {
      setStripeBusy(false);
    }
  };

  const amount = types[type]?.amount ?? 0;
  const gcash = settings || {};

  return (
    <div className="page-card" style={{ maxWidth: 720 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>Pay Now</h1>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Scan QR to pay and submit proof, or schedule cash handover</p>
        </div>
        <div className="filter-tabs">
          <button type="button" className={`filter-tab${payMethod === 'qr' ? ' active' : ''}`} onClick={() => setPayMethod('qr')}>📲 Digital / QR</button>
          <button type="button" className={`filter-tab${payMethod === 'stripe' ? ' active' : ''}`} style={{ borderColor: '#c7d2fe', color: '#4338ca', fontWeight: 600 }} onClick={() => setPayMethod('stripe')}>💳 Card (Stripe)</button>
          <button type="button" className={`filter-tab${payMethod === 'cash' ? ' active' : ''}`} onClick={() => setPayMethod('cash')}>💵 Cash Notice</button>
        </div>
      </div>

      {payMethod === 'qr' && (
        <div className="payment-stepper">
          <div className="pay-card-section">
            <div className="pay-step-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="pay-step-num">1</span>
                <span>Choose Payment QR / E-Wallet</span>
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button type="button" className={`filter-tab${qrSource === 'gcash' ? ' active' : ''}`} style={{ color: '#0284c7' }} onClick={() => setQrSource('gcash')}>💙 GCash QR</button>
                <button type="button" className={`filter-tab${qrSource === 'maya' ? ' active' : ''}`} style={{ color: '#059669' }} onClick={() => setQrSource('maya')}>💚 Maya QR</button>
              </div>
            </div>

            {qrSource === 'gcash' ? (
              <div className="qr-hero-box">
                {gcash.gcashQrUrl ? (
                  <img
                    src={gcash.gcashQrUrl}
                    alt="Landlady GCash QR"
                    style={{ width: 190, height: 190, borderRadius: 10, boxShadow: '0 4px 14px rgba(0,0,0,0.08)', background: '#fff', padding: 8, border: '1.5px solid #bae6fd', objectFit: 'contain' }}
                  />
                ) : (
                  <div style={{ color: 'var(--muted)', fontSize: 13, padding: '24px 10px' }}>
                    No GCash QR uploaded yet. Please ask your landlady.
                  </div>
                )}
                <div style={{ fontSize: 14, fontWeight: 800, color: '#0369a1', marginTop: 8 }}>
                  Account Name: {gcash.gcashAccountName || 'Emerita M.'}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 3, fontFamily: 'monospace' }}>
                  GCash: {gcash.gcashAccountNumber || '—'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, maxWidth: 340, lineHeight: 1.4 }}>
                  {gcash.instructions || ''}
                </div>
              </div>
            ) : (
              <div className="qr-hero-box">
                {gcash.mayaQrUrl ? (
                  <img
                    src={gcash.mayaQrUrl}
                    alt="Landlady Maya QR"
                    style={{ width: 190, height: 190, borderRadius: 10, boxShadow: '0 4px 14px rgba(0,0,0,0.08)', background: '#fff', padding: 8, border: '1.5px solid #a7f3d0', objectFit: 'contain' }}
                  />
                ) : (
                  <div style={{ color: 'var(--muted)', fontSize: 13, padding: '24px 10px' }}>
                    No Maya QR uploaded yet. Please ask your landlady.
                  </div>
                )}
                <div style={{ fontSize: 14, fontWeight: 800, color: '#047857', marginTop: 8 }}>
                  Account Name: {gcash.mayaAccountName || 'Emerita M.'}
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginTop: 3, fontFamily: 'monospace' }}>
                  Maya: {gcash.mayaAccountNumber || '—'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6, maxWidth: 340, lineHeight: 1.4 }}>
                  {gcash.instructions || ''}
                </div>
              </div>
            )}
          </div>

          <div className="pay-card-section">
            <div className="pay-step-header"><span className="pay-step-num">2</span><span>Payment Type &amp; Fixed Amount</span></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label className="profile-label" htmlFor="qr-payment-type">Payment Type</label>
                <select id="qr-payment-type" className="profile-input" value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="rent">Monthly Rent Payment</option>
                  <option value="reservation">Room Reservation Fee</option>
                </select>
              </div>
              <div>
                <label className="profile-label" htmlFor="qr-payment-amount">Amount to Pay</label>
                <input
                  type="text"
                  id="qr-payment-amount"
                  className="profile-input"
                  value={`PHP ${amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                  readOnly
                  disabled
                />
              </div>
            </div>
          </div>

          <div className="pay-card-section">
            <div className="pay-step-header"><span className="pay-step-num">3</span><span>Upload Payment Receipt</span></div>
            <label
              className={`upload-zone${dragover ? ' dragover' : ''}`}
              htmlFor="pay-receipt-file-input"
              style={{ cursor: 'pointer' }}
              onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); setDragover(true); }}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragover(true); }}
              onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); setDragover(false); }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragover(false);
                chooseFile(e.dataTransfer?.files?.[0]);
              }}
            >
              <div style={{ fontSize: 24, marginBottom: 4 }}>📎</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                {file ? `✓ Receipt Attached: ${file.name} (Click to change)` : 'Click to select payment receipt (JPG, PNG, PDF)'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Maximum file size: 5 MB</div>
            </label>
            <input
              type="file"
              id="pay-receipt-file-input"
              ref={inputRef}
              accept=".jpg,.jpeg,.png,.pdf"
              style={{ display: 'none' }}
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
            {fileError && (
              <div className="field-error-msg" style={{ display: 'block' }}>{fileError}</div>
            )}
            {file && (
              <div className="receipt-preview-wrap" style={{ display: 'flex' }}>
                <img className="receipt-preview-img" src={previewUrl} alt="Proof preview" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {file.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{`${(file.size / 1024).toFixed(0)} KB`}</div>
                </div>
                <button type="button" className="btn-outline" style={{ padding: '4px 8px', fontSize: 11 }} onClick={removeFile}>✕ Remove</button>
              </div>
            )}
          </div>

          <div className="pay-card-section">
            <div className="pay-step-header"><span className="pay-step-num">4</span><span>Transaction Reference No.</span></div>
            <label className="profile-label" htmlFor="pay-reference-input">Reference No. / Reference ID provided by your payment provider</label>
            {ocrBadge && (
              <div
                style={{
                  marginBottom: 6,
                  padding: '6px 10px',
                  background: ocrBadge.tone === 'ok' ? '#ecfdf5' : ocrBadge.tone === 'warn' ? '#fffbeb' : '#f8fafc',
                  border: `1px solid ${ocrBadge.tone === 'ok' ? '#a7f3d0' : ocrBadge.tone === 'warn' ? '#fde68a' : '#cbd5e1'}`,
                  borderRadius: 6,
                  fontSize: 11,
                  color: ocrBadge.tone === 'ok' ? '#065f46' : ocrBadge.tone === 'warn' ? '#92400e' : '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>{ocrBadge.tone === 'ok' ? '✅' : ocrBadge.tone === 'warn' ? '⚠️' : 'ℹ️'}</span>
                <span>{ocrBadge.message}</span>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                id="pay-reference-input"
                className="profile-input"
                placeholder="e.g. 0021 547 896321 or PAY-20261020-2F9E14 — or upload screenshot to auto-fill"
                maxLength={80}
                autoComplete="off"
                style={{ flex: 1 }}
                value={reference}
                onChange={(e) => {
                  setReference(e.target.value);
                  setRefError('');
                }}
              />
              {ocrScanning && (
                <div style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap', padding: '4px 8px' }}>🔍 Scanning…</div>
              )}
            </div>
            {refError && <div className="field-error-msg" style={{ display: 'block' }}>{refError}</div>}
          </div>

          {feedback && <div style={feedbackStyle(feedback.tone)}>{feedback.node}</div>}

          {submitted ? (
            <button type="button" className="btn-primary" disabled>✓ Proof Submitted</button>
          ) : (
            <button type="button" className="btn-primary" onClick={submitProof} disabled={submitting}>
              {submitting ? 'Submitting Proof…' : '🚀 Submit Payment Proof'}
            </button>
          )}
        </div>
      )}

      {payMethod === 'cash' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
          <div className="pay-card-section">
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>💵 In-Person Cash Payment</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
              You may hand over cash directly to the landlady. Once you submit this notice, your payment will be marked pending landlady verification. No digital receipt upload is required.
            </div>
          </div>
          <div className="pay-card-section">
            <label className="profile-label" htmlFor="cash-remarks">Optional Note / Handover Time</label>
            <input
              type="text"
              id="cash-remarks"
              className="profile-input"
              placeholder="e.g. Will pay cash at the office on due date"
              maxLength={160}
              value={cashRemarks}
              onChange={(e) => setCashRemarks(e.target.value)}
            />
          </div>
          {cashFeedback && <div style={feedbackStyle(cashFeedback.tone)}>{cashFeedback.node}</div>}
          <button type="button" className="btn-primary" onClick={submitCash} disabled={cashBusy}>
            {cashBusy ? 'Submitting…' : 'Submit Cash Payment Notice'}
          </button>
        </div>
      )}

      {payMethod === 'stripe' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 16 }}>
          <div className="pay-card-section" style={{ background: '#f8fafc', border: '1.5px solid #c7d2fe', borderRadius: 10, padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: 26 }}>💳</span>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#1e1b4b' }}>Automated Card Checkout (Stripe)</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Pay securely using Visa, Mastercard, or debit card</div>
              </div>
            </div>
            <div style={{ margin: '12px 0', padding: 12, background: '#fff', borderRadius: 8, border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>Payment For:</span>
                <strong>{type === 'reservation' ? 'Room Reservation Deposit' : 'Monthly Room Rent'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                <span style={{ fontWeight: 700 }}>Total Amount:</span>
                <strong style={{ color: 'var(--indigo)', fontSize: 18 }}>{pesoFull(amount)}</strong>
              </div>
            </div>
            <div style={{ fontSize: 12, color: '#047857', background: '#ecfdf5', padding: '8px 12px', borderRadius: 6, border: '1px solid #a7f3d0', marginBottom: 14, lineHeight: 1.4 }}>
              ✨ <strong>Instant &amp; Automated:</strong> Your bill will be automatically marked as <strong>PAID</strong> in real time. No receipt screenshot upload or manual verification required!
            </div>
            {stripeFeedback && (
              <div
                style={{
                  display: 'block',
                  padding: '12px 14px',
                  borderRadius: 7,
                  fontSize: 13,
                  marginBottom: 10,
                  background: stripeEnabled ? '#fef2f2' : '#fff7ed',
                  color: stripeEnabled ? '#991b1b' : '#c2410c',
                }}
              >
                {stripeFeedback}
              </div>
            )}
            <button type="button" className="btn-primary" onClick={startStripe} disabled={!stripeEnabled || stripeBusy}>
              <span>{stripeBusy ? 'Redirecting to Stripe…' : 'Pay with Stripe Checkout ↗'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
