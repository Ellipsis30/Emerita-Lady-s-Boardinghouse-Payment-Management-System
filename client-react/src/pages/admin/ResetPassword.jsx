import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { Alert, BackLink, LockIcon, PasswordToggle, TextField } from '../../components/FormBits.jsx';

const ShieldIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const validateNewPassword = (value) => {
  if (!value) return 'Password is required.';
  if (value.length < 8) return 'Password must be at least 8 characters long.';
  if (new TextEncoder().encode(value).length > 72) return 'Password must be no more than 72 bytes.';
  return null;
};

const validateConfirm = (password, confirmation) => {
  if (!confirmation) return 'Please confirm your password.';
  if (password !== confirmation) return 'Passwords do not match.';
  return null;
};

export default function AdminResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const code = (searchParams.get('code') || sessionStorage.getItem('reset_verified_code') || '').trim();
  const codeValid = /^\d{6}$/.test(code);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(
    codeValid ? null : { type: 'error', message: 'No valid reset code was found. Please request a new code to continue.' }
  );
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setAlert(null);

    const next = {
      newPassword: validateNewPassword(newPassword),
      confirmPassword: validateConfirm(newPassword, confirmPassword),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    if (!codeValid) {
      setAlert({ type: 'error', message: 'No valid reset code was found. Please request a new code to continue.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/landlady/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Password reset failed. Please try again.');

      setAlert({ type: 'success', message: data.message || 'Password updated successfully! Redirecting to login...' });
      sessionStorage.removeItem('reset_verified_code');
      setDone(true);
      setTimeout(() => navigate('/admin/login', { replace: true }), 1500);
    } catch (err) {
      setAlert({ type: 'error', message: err.message || 'Network error. Please make sure the server is running.' });
      setSubmitting(false);
    }
  };

  return (
    <AuthShell variant="admin">
      <div className="header">
        <h2>Create New Password</h2>
        <p>Choose a secure, strong password for your landlady account.</p>
      </div>

      <Alert alert={alert} />

      {!done && (
        <form onSubmit={handleSubmit} noValidate>
          <TextField
            id="new-password"
            label="New Password"
            type={showNew ? 'text' : 'password'}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            minLength={8}
            icon={<LockIcon />}
            trailing={<PasswordToggle shown={showNew} onToggle={() => setShowNew((s) => !s)} />}
            hint="Use at least 8 characters with a mix of letters and numbers."
            error={errors.newPassword}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            onFocus={() => setErrors((prev) => ({ ...prev, newPassword: null }))}
            onBlur={() => setErrors((prev) => ({ ...prev, newPassword: validateNewPassword(newPassword) }))}
          />
          <TextField
            id="confirm-password"
            label="Confirm New Password"
            type={showConfirm ? 'text' : 'password'}
            placeholder="Re-enter your new password"
            autoComplete="new-password"
            minLength={8}
            icon={<ShieldIcon />}
            trailing={<PasswordToggle shown={showConfirm} onToggle={() => setShowConfirm((s) => !s)} />}
            error={errors.confirmPassword}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            onFocus={() => setErrors((prev) => ({ ...prev, confirmPassword: null }))}
            onBlur={() =>
              setErrors((prev) => ({ ...prev, confirmPassword: validateConfirm(newPassword, confirmPassword) }))
            }
          />

          <button type="submit" className="btn" disabled={submitting || !codeValid}>
            {submitting ? 'Updating Password...' : 'Update Password'}
          </button>
        </form>
      )}

      <div className="footer-links">
        <BackLink to="/admin/login">Back to Login</BackLink>
        <Link to="/admin/forgot-password" className="code-link">Need to request a new code? Click here</Link>
      </div>
    </AuthShell>
  );
}
