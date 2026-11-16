import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import OtpInput from '../../components/OtpInput.jsx';
import { Alert, BackLink, MailIcon } from '../../components/FormBits.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';

function readCutoff() {
  try {
    const raw = localStorage.getItem('tenant_cutoff_notice');
    const data = raw ? JSON.parse(raw) : null;
    if (!data || data.show !== true || data.daysLeft == null) return null;
    const days = Number(data.daysLeft);
    if (days > 5) return null;

    const title = days < 0 ? 'Urgent: Service Cut-off Date Passed' : days === 0 ? 'Urgent: Cut-off Deadline is Today' : 'Upcoming Cut-off Notice';
    let message = data.message || '';
    if (data.cutOffDate) {
      const dateStr = new Date(data.cutOffDate).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
      const daysText = days < 0 ? `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} past cut-off` : days === 0 ? 'Deadline is today' : `${days} day${days === 1 ? '' : 's'} left`;
      message = `Cut-off date: ${dateStr} · ${daysText}`;
    }
    const amount = data.amountDue != null ? `Amount due: ₱${Number(data.amountDue).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : '';
    return { title, message, amount };
  } catch {
    localStorage.removeItem('tenant_cutoff_notice');
    return null;
  }
}

export default function VerifyCode() {
  const navigate = useNavigate();
  const { loginTenant } = useAuth();
  const [searchParams] = useSearchParams();

  const initialIdentifier =
    (searchParams.get('identifier') || searchParams.get('email') || sessionStorage.getItem('pending_login_email') || '').trim();

  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [showEmailField, setShowEmailField] = useState(!initialIdentifier);
  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [alert, setAlert] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [cutoff] = useState(readCutoff);

  const [resendSeconds, setResendSeconds] = useState(0);
  const [resendSending, setResendSending] = useState(false);
  const timerRef = useRef(null);
  const emailRef = useRef(null);

  useEffect(() => {
    if (!showEmailField) return;
    emailRef.current?.focus();
  }, [showEmailField]);

  useEffect(() => () => clearInterval(timerRef.current), []);

  const startCountdown = (seconds) => {
    clearInterval(timerRef.current);
    setResendSeconds(seconds);
    timerRef.current = setInterval(() => {
      setResendSeconds((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const submitCode = async (codeOverride) => {
    if (verifying) return;
    const code = codeOverride ?? otp;
    setAlert(null);
    setOtpError(false);

    const email = identifier.trim();
    if (!email) {
      setAlert({ type: 'error', message: 'Please enter your registered email address.' });
      setShowEmailField(true);
      return;
    }
    if (!code || code.length < 6) {
      setAlert({ type: 'error', message: 'Please enter the complete 6-digit verification code.' });
      setOtpError(true);
      return;
    }

    setVerifying(true);
    try {
      const res = await fetch('/api/tenant/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email, otp: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Invalid or expired verification code.');

      setAlert({ type: 'success', message: 'Verification successful! Redirecting to your dashboard…' });
      loginTenant(data.token, data.tenant);
      sessionStorage.removeItem('pending_login_email');
      setTimeout(() => navigate('/dashboard', { replace: true }), 1000);
    } catch (err) {
      setAlert({ type: 'error', message: err.message || 'Verification failed. Please try again.' });
      setOtpError(true);
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    const email = identifier.trim();
    if (!email) {
      setAlert({ type: 'error', message: 'Please enter your email address to receive a new code.' });
      setShowEmailField(true);
      return;
    }
    setResendSending(true);
    try {
      const res = await fetch('/api/tenant/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to resend verification code.');
      setAlert({ type: 'success', message: data.message || `A new code was sent to ${email}.` });
      setOtp('');
      setOtpError(false);
      startCountdown(60);
    } catch (err) {
      setAlert({ type: 'error', message: err.message || 'Failed to resend code. Please try again later.' });
    } finally {
      setResendSending(false);
    }
  };

  return (
    <AuthShell wide>
      <div className="header">
        <h2>Two-Factor Verification</h2>
        <p>Enter the 6-digit verification code sent to your email</p>
      </div>

      {cutoff && (
        <div className="cutoff-banner" role="status">
          <strong>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{cutoff.title}</span>
          </strong>
          <span>{cutoff.message}</span>
          <span>{cutoff.amount}</span>
        </div>
      )}

      <Alert alert={alert} />

      {!showEmailField && (
        <div className="email-badge-wrap">
          <div className="email-info">
            <span className="email-label">Code sent to</span>
            <strong className="email-val">{identifier}</strong>
          </div>
          <button type="button" className="email-change-btn" onClick={() => setShowEmailField(true)}>Change</button>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); submitCode(); }} autoComplete="off">
        {showEmailField && (
          <div className="form-group">
            <label htmlFor="identifier">Email Address</label>
            <div className="input-wrapper">
              <span className="input-icon-left"><MailIcon /></span>
              <input
                ref={emailRef}
                type="email"
                id="identifier"
                placeholder="example@gmail.com"
                autoComplete="email"
                required
                className="has-left-icon"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="form-group" style={{ marginBottom: 22 }}>
          <label>6-Digit Verification Code</label>
          <OtpInput
            value={otp}
            onChange={(next) => { setOtp(next); setAlert(null); setOtpError(false); }}
            onComplete={(code) => submitCode(code)}
            error={otpError}
            autoFocus={!showEmailField}
          />

          <div className="otp-actions-row">
            <span className="hint" style={{ marginTop: 0 }}>Code valid for 10 minutes</span>
            <div className="resend-wrap">
              <span>Didn’t get a code?</span>
              {resendSeconds > 0 ? (
                <span className="resend-timer">(Resend in {resendSeconds}s)</span>
              ) : (
                <button type="button" className="resend-btn" onClick={handleResend} disabled={resendSending}>
                  {resendSending ? 'Sending…' : 'Resend code'}
                </button>
              )}
            </div>
          </div>
        </div>

        <button type="submit" className="btn" disabled={verifying}>
          {verifying ? 'Verifying code…' : 'Verify & Log In'}
        </button>
      </form>

      <div className="footer-links">
        <BackLink to="/login">Back to Login</BackLink>
      </div>
    </AuthShell>
  );
}
