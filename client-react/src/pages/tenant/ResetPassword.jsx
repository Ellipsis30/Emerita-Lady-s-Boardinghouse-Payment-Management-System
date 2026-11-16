import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { Alert, BackLink, PasswordToggle, TextField } from '../../components/FormBits.jsx';

const LockIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const ShieldIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const code = (searchParams.get('code') || sessionStorage.getItem('reset_verified_code') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [alert, setAlert] = useState(
    code ? null : { type: 'error', message: 'No verification code found. Please verify your code first or request a new one.' }
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!code) {
      setAlert({ type: 'error', message: 'Verification code is missing. Please go back to verify your code.' });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setAlert({ type: 'error', message: 'Password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setAlert({ type: 'error', message: 'Passwords do not match. Please re-enter both passwords.' });
      return;
    }

    setSubmitting(true);
    setAlert(null);
    try {
      const res = await fetch('/api/tenant/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: code, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Password reset failed.');
      setAlert({ type: 'success', message: data.message || 'Password successfully updated! Redirecting to login…' });
      sessionStorage.removeItem('reset_verified_code');
      sessionStorage.removeItem('pending_reset_email');
      setTimeout(() => navigate('/login', { replace: true }), 1500);
    } catch (err) {
      setAlert({ type: 'error', message: err.message || 'Failed to reset password. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div className="header">
        <h2>Create New Password</h2>
        <p>Your code was verified. Choose a strong new password for your account.</p>
      </div>

      <Alert alert={alert} />

      <form onSubmit={handleSubmit}>
        <TextField
          id="new-password"
          label="New Password"
          type={showNew ? 'text' : 'password'}
          placeholder="Enter new password"
          required
          minLength={6}
          autoComplete="new-password"
          icon={<LockIcon />}
          trailing={<PasswordToggle shown={showNew} onToggle={() => setShowNew((s) => !s)} />}
          hint="Use at least 6 characters with a combination of letters and numbers."
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <TextField
          id="confirm-password"
          label="Confirm New Password"
          type={showConfirm ? 'text' : 'password'}
          placeholder="Re-type new password"
          required
          minLength={6}
          autoComplete="new-password"
          icon={<ShieldIcon />}
          trailing={<PasswordToggle shown={showConfirm} onToggle={() => setShowConfirm((s) => !s)} />}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <button type="submit" className="btn" disabled={submitting || !code}>
          {submitting ? 'Updating password…' : 'Update Password'}
        </button>
      </form>

      <div className="footer-links">
        <BackLink to="/login">Back to Login</BackLink>
        <Link to="/forgot-password" className="code-link">Need to request a new code? Click here</Link>
      </div>
    </AuthShell>
  );
}
