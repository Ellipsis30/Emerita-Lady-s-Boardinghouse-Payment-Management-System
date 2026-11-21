import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import '../../styles/tenant/paynow.css';

const DEFAULT_TYPES = {
  rent: { label: 'Monthly Rent Payment', amount: 1100 },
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

// Minimalist line icons, same weight as the tenant nav.
const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

const QrIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <path d="M14 14h3v3h-3z" />
    <path d="M20 14v.01M20 20v.01M17 20v.01" />
  </svg>
);

const CardIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="2" y="5" width="20" height="14" rx="2.5" />
    <line x1="2" y1="10" x2="22" y2="10" />
  </svg>
);

const CashIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="2" y="6" width="20" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 12h.01M18 12h.01" />
  </svg>
);

const UploadIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M12 16V4" />
    <path d="m7 9 5-5 5 5" />
    <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="m4 12 5 5L20 6" />
  </svg>
);

const InfoIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

const AlertIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <path d="M12 3 2.5 20h19L12 3Z" />
    <path d="M12 9v5M12 17h.01" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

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
        if (!cancelled && data) {
          setStatement(data);
          const billTotal = Number(data.totalDue) || Number(data.lines?.rent);
          if (billTotal > 0) {
            setTypes((prev) => ({
              ...prev,
              rent: {
                ...prev.rent,
                amount: billTotal,
              },
            }));
          }
        }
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
          showToast('Card payment approved. Your bill is marked as paid.', 5000);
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
          enabled ? '' : 'Card payments are temporarily disabled. The landlady has switched off the Stripe gateway.'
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
            <strong>Proof submitted</strong>
            <p>{data.message || 'Your receipt is waiting for the landlady to verify it.'}</p>
            <p className="paynow-feedback-meta">
              Status: pending verification · Reference: {data.payment?.referenceNumber || reference}
            </p>
            {data.storage?.mode === 'cloudinary' && (
              <p className="paynow-feedback-meta">Receipt saved to secure cloud storage.</p>
            )}
            {data.ocr?.extracted && data.ocr?.referenceNumber && (
              <p className="paynow-feedback-meta">
                Reference {data.ocr.referenceNumber} was read automatically from your receipt.
              </p>
            )}
            <button type="button" className="paynow-link-btn" onClick={() => navigate('/dashboard')}>
              Back to dashboard
            </button>
          </>
        ),
      });
      showToast('Payment proof submitted.');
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
            <strong>Cash notice sent</strong>
            <p>{data.message || 'The landlady has been notified.'}</p>
            <p className="paynow-feedback-meta">
              Reference: {data.referenceNumber || 'Pending'} · Status: pending approval
            </p>
          </>
        ),
      });
      showToast('Cash notice submitted.');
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

  const amount = type === 'rent' && statement?.totalDue != null
    ? Number(statement.totalDue)
    : (types[type]?.amount ?? (type === 'rent' ? 1100 : 500));
  const gcash = settings || {};

  return (
    <div className="paynow-page">
      <header className="paynow-head">
        <div className="paynow-head-text">
          <h1>Pay Now</h1>
          <p>Scan the QR, upload your receipt, and send the reference number.</p>
        </div>
        <div className="paynow-tabs" role="tablist" aria-label="Payment method">
          <button
            type="button"
            role="tab"
            aria-selected={payMethod === 'qr'}
            className={payMethod === 'qr' ? 'active' : ''}
            onClick={() => setPayMethod('qr')}
          >
            <QrIcon /> QR / E-Wallet
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={payMethod === 'stripe'}
            className={payMethod === 'stripe' ? 'active' : ''}
            onClick={() => setPayMethod('stripe')}
          >
            <CardIcon /> Card
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={payMethod === 'cash'}
            className={payMethod === 'cash' ? 'active' : ''}
            onClick={() => setPayMethod('cash')}
          >
            <CashIcon /> Cash
          </button>
        </div>
      </header>

      {payMethod === 'qr' && (
        <div className="paynow-grid">
          <section className="paynow-card" aria-labelledby="paynow-pick-title">
            <div className="paynow-card-head">
              <span className="paynow-step">1</span>
              <div>
                <h2 id="paynow-pick-title">Choose how to pay</h2>
                <p>Scan the landlady's QR in your e-wallet app.</p>
              </div>
            </div>

            <div className="paynow-segmented" role="tablist" aria-label="E-wallet">
              <button
                type="button"
                role="tab"
                aria-selected={qrSource === 'gcash'}
                className={qrSource === 'gcash' ? 'active' : ''}
                onClick={() => setQrSource('gcash')}
              >
                GCash
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={qrSource === 'maya'}
                className={qrSource === 'maya' ? 'active' : ''}
                onClick={() => setQrSource('maya')}
              >
                Maya
              </button>
            </div>

            <div className="paynow-qr">
              {qrSource === 'gcash' ? (
                gcash.gcashQrUrl ? (
                  <img src={gcash.gcashQrUrl} alt="Landlady GCash QR code" />
                ) : (
                  <div className="paynow-qr-empty">
                    <QrIcon />
                    <span>No GCash QR uploaded yet. Please ask your landlady.</span>
                  </div>
                )
              ) : gcash.mayaQrUrl ? (
                <img src={gcash.mayaQrUrl} alt="Landlady Maya QR code" />
              ) : (
                <div className="paynow-qr-empty">
                  <QrIcon />
                  <span>No Maya QR uploaded yet. Please ask your landlady.</span>
                </div>
              )}
            </div>

            <div className="paynow-account">
              <div>
                <span className="paynow-account-label">Account name</span>
                <span className="paynow-account-value">
                  {qrSource === 'gcash' ? gcash.gcashAccountName || 'Emerita M.' : gcash.mayaAccountName || 'Emerita M.'}
                </span>
              </div>
              <div>
                <span className="paynow-account-label">{qrSource === 'gcash' ? 'GCash number' : 'Maya number'}</span>
                <span className="paynow-account-value paynow-mono">
                  {qrSource === 'gcash' ? gcash.gcashAccountNumber || '—' : gcash.mayaAccountNumber || '—'}
                </span>
              </div>
            </div>

            {gcash.instructions && <p className="paynow-instructions">{gcash.instructions}</p>}

            <div className="paynow-type">
              <div className="paynow-field">
                <label htmlFor="qr-payment-type">Payment type</label>
                <select id="qr-payment-type" className="paynow-input" value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="rent">Monthly rent payment</option>
                  <option value="reservation">Room reservation fee</option>
                </select>
              </div>
              <div className="paynow-amount">
                <span className="paynow-account-label">Amount</span>
                <strong>{pesoFull(amount)}</strong>
              </div>
            </div>
          </section>

          <div className="paynow-side">
            <section className="paynow-card paynow-upload" aria-labelledby="paynow-upload-title">
              <div className="paynow-card-head">
                <span className="paynow-step">2</span>
                <div>
                  <h2 id="paynow-upload-title">Upload receipt</h2>
                  <p>JPG, PNG or PDF — up to 5 MB.</p>
                </div>
              </div>

              <label
                className={`paynow-drop${file ? ' has-file' : ''}${dragover ? ' dragover' : ''}`}
                htmlFor="pay-receipt-file-input"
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
                {file ? (
                  <>
                    <img className="paynow-thumb" src={previewUrl} alt="Receipt preview" />
                    <span className="paynow-file-meta">
                      <span className="paynow-file-name">{file.name}</span>
                      <span className="paynow-file-size">{`${(file.size / 1024).toFixed(0)} KB · click to change`}</span>
                    </span>
                    <button
                      type="button"
                      className="paynow-file-remove"
                      aria-label="Remove receipt"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeFile();
                      }}
                    >
                      <CloseIcon />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="paynow-drop-icon"><UploadIcon /></span>
                    <span className="paynow-drop-title">Drop your receipt here</span>
                    <span className="paynow-drop-hint">or click to browse your files</span>
                  </>
                )}
              </label>
              <input
                type="file"
                id="pay-receipt-file-input"
                ref={inputRef}
                accept=".jpg,.jpeg,.png,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />

              {fileError && <p className="paynow-error">{fileError}</p>}
            </section>

            <section className="paynow-card paynow-ref" aria-labelledby="paynow-ref-title">
              <div className="paynow-card-head">
                <span className="paynow-step">3</span>
                <div>
                  <h2 id="paynow-ref-title">Transaction reference</h2>
                  <p>Copy it from your e-wallet receipt.</p>
                </div>
              </div>

              {ocrBadge && (
                <div className={`paynow-note ${ocrBadge.tone}`}>
                  <span className="paynow-note-icon">
                    {ocrBadge.tone === 'ok' ? <CheckIcon /> : ocrBadge.tone === 'warn' ? <AlertIcon /> : <InfoIcon />}
                  </span>
                  <span>{ocrBadge.message}</span>
                </div>
              )}

              <div className="paynow-field">
                <label htmlFor="pay-reference-input">Reference number</label>
                <input
                  type="text"
                  id="pay-reference-input"
                  className={`paynow-input${refError ? ' invalid' : ''}`}
                  placeholder="e.g. 0021 547 896321"
                  maxLength={80}
                  autoComplete="off"
                  value={reference}
                  onChange={(e) => {
                    setReference(e.target.value);
                    setRefError('');
                  }}
                />
              </div>

              {ocrScanning && <p className="paynow-scan">Reading the receipt…</p>}
              {refError && <p className="paynow-error">{refError}</p>}

              {feedback && (
                <div className={`paynow-feedback ${feedback.tone}`} role="status">
                  <span className="paynow-feedback-icon">
                    {feedback.tone === 'ok' ? <CheckIcon /> : <AlertIcon />}
                  </span>
                  <div>{feedback.node}</div>
                </div>
              )}

              {!submitted && (
                <button type="button" className="paynow-submit" onClick={submitProof} disabled={submitting}>
                  {submitting ? 'Submitting proof…' : 'Submit payment proof'}
                </button>
              )}
            </section>
          </div>
        </div>
      )}

      {payMethod === 'cash' && (
        <div className="paynow-single">
          <section className="paynow-card" aria-labelledby="paynow-cash-title">
            <div className="paynow-card-head">
              <span className="paynow-step">1</span>
              <div>
                <h2 id="paynow-cash-title">Pay in person</h2>
                <p>Hand the cash to the landlady at the boarding house.</p>
              </div>
            </div>

            <div className="paynow-amount-block">
              <span className="paynow-account-label">Amount due</span>
              <strong>{pesoFull(statement?.totalDue || 0)}</strong>
            </div>

            <ul className="paynow-list">
              <li>Give the exact amount to the landlady.</li>
              <li>She marks the payment as received.</li>
              <li>Your bill updates automatically.</li>
            </ul>
          </section>

          <section className="paynow-card" aria-labelledby="paynow-cash-note-title">
            <div className="paynow-card-head">
              <span className="paynow-step">2</span>
              <div>
                <h2 id="paynow-cash-note-title">Add a note and send</h2>
                <p>Optional — say when you plan to hand it over. The landlady is notified right away.</p>
              </div>
            </div>
            <div className="paynow-field">
              <label htmlFor="cash-remarks">Note</label>
              <input
                type="text"
                id="cash-remarks"
                className="paynow-input"
                placeholder="e.g. Paying cash at the office on the due date"
                maxLength={160}
                value={cashRemarks}
                onChange={(e) => setCashRemarks(e.target.value)}
              />
            </div>

            {cashFeedback && (
              <div className={`paynow-feedback ${cashFeedback.tone}`} role="status">
                <span className="paynow-feedback-icon">
                  {cashFeedback.tone === 'ok' ? <CheckIcon /> : <AlertIcon />}
                </span>
                <div>{cashFeedback.node}</div>
              </div>
            )}

            <button type="button" className="paynow-submit" onClick={submitCash} disabled={cashBusy}>
              {cashBusy ? 'Submitting…' : 'Submit cash notice'}
            </button>
          </section>
        </div>
      )}

      {payMethod === 'stripe' && (
        <div className="paynow-single">
          <section className="paynow-card" aria-labelledby="paynow-card-title">
            <div className="paynow-card-head">
              <span className="paynow-step">1</span>
              <div>
                <h2 id="paynow-card-title">Pay by card</h2>
                <p>Visa, Mastercard or debit card, handled by Stripe.</p>
              </div>
            </div>

            <div className="paynow-amount-block">
              <span className="paynow-account-label">Amount due</span>
              <strong>{pesoFull(amount)}</strong>
            </div>

            <ul className="paynow-list">
              <li>You are redirected to Stripe's secure checkout.</li>
              <li>Your bill is marked paid as soon as the card clears.</li>
              <li>No receipt upload or manual verification needed.</li>
            </ul>
          </section>

          <section className="paynow-card">
            <div className="paynow-card-head">
              <span className="paynow-step">2</span>
              <div>
                <h2>Ready to pay</h2>
                <p>You will come back here after checkout.</p>
              </div>
            </div>

            {stripeFeedback && (
              <div className={`paynow-feedback ${stripeEnabled ? 'err' : 'warn'}`} role="status">
                <span className="paynow-feedback-icon">
                  <AlertIcon />
                </span>
                <div>{stripeFeedback}</div>
              </div>
            )}

            <button type="button" className="paynow-submit" onClick={startStripe} disabled={!stripeEnabled || stripeBusy}>
              {stripeBusy ? 'Opening Stripe…' : 'Pay with card'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
