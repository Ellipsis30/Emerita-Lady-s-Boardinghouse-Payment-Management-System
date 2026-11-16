import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import OtpInput from '../../components/OtpInput.jsx';
import { Alert, BackLink, MailIcon } from '../../components/FormBits.jsx';

export default function AdminVerifyResetCode() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const email = (searchParams.get('email') || sessionStorage.getItem('pending_reset_email') || '').trim();

  const [code, setCode] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [alert, setAlert] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const submit = async (override) => {
    if (verifying) return;
    const token = override ?? code;
    setAlert(null);
    setOtpError(false);

    if (!token || token.length !== 6) {
      setOtpError(true);
      setAlert({ type: 'error', message: 'Please enter the complete 6-digit verification code.' });
      return;
    }

    setVerifying(true);
    try {
      const res = await fetch('/api/landlady/verify-reset-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAlert({ type: 'error', message: data.message || 'Invalid or expired code. Please request a new one.' });
        setOtpError(true);
        return;
      }

      setAlert({ type: 'success', message: data.message || 'Code verified! Redirecting to set your new password…' });
      sessionStorage.removeItem('pending_reset_email');
      sessionStorage.setItem('reset_verified_code', token);
      setTimeout(() => navigate(`/admin/reset-password?code=${encodeURIComponent(token)}`), 1000);
    } catch {
      setAlert({ type: 'error', message: 'Network error. Please make sure the server is running.' });
      setOtpError(true);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AuthShell variant="admin">
      <div className="header">
        <h2>Verify Reset Code</h2>
        <p>We've sent a 6-digit verification code to your registered admin email.</p>
      </div>

      {email && (
        <div className="email-info-badge">
          <MailIcon />
          <span>Code sent to: <strong className="email-val">{email}</strong></span>
        </div>
      )}

      <Alert alert={alert} />

      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="form-group">
          <label>6-Digit Verification Code</label>
          <OtpInput
            value={code}
            onChange={(next) => {
              setCode(next);
              setAlert(null);
              setOtpError(false);
            }}
            onComplete={(next) => submit(next)}
            error={otpError}
          />
          <div className="hint">Tip: You can paste your entire 6-digit code directly into the first box.</div>
        </div>

        <button type="submit" className="btn" disabled={verifying}>
          {verifying ? 'Verifying…' : 'Verify Code'}
        </button>
      </form>

      <div className="footer-links">
        <BackLink to="/admin/forgot-password">Request a different code</BackLink>
        <Link to="/admin/login" className="code-link">Return to Login</Link>
      </div>
    </AuthShell>
  );
}
