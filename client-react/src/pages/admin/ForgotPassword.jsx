import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { Alert, BackLink, MailIcon, TextField } from '../../components/FormBits.jsx';

const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

export default function AdminForgotPassword() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState(null);
  const [alert, setAlert] = useState(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const value = identifier.trim();
    const emailErr = !value
      ? 'Email address is required.'
      : !emailRgx.test(value)
        ? 'Please enter a valid email address (e.g. emerita@example.com).'
        : null;
    setError(emailErr);
    if (emailErr) return;

    setSending(true);
    setAlert(null);
    try {
      const res = await fetch('/api/landlady/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: value }),
      });
      let data = {};
      try {
        data = await res.json();
      } catch {
        /* rate limiter may not answer with JSON */
      }
      if (!res.ok) {
        throw new Error(
          data.message ||
            (res.status === 429
              ? 'Too many attempts. Please wait a few minutes and try again.'
              : 'Something went wrong. Please try again.')
        );
      }

      sessionStorage.setItem('pending_reset_email', value);
      setAlert({
        type: 'success',
        message: data.message || 'If an account exists with this email, a verification code has been sent.',
      });
      setTimeout(() => navigate(`/admin/verify-reset-code?email=${encodeURIComponent(value)}`), 1500);
    } catch (err) {
      setAlert({ type: 'error', message: err.message || 'Unable to process your request. Please try again.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell variant="admin">
      <div className="header">
        <h2>Forgot your password?</h2>
        <p>Enter your registered admin email and we'll send you a reset code.</p>
      </div>

      <Alert alert={alert} />

      <form onSubmit={handleSubmit} noValidate>
        <TextField
          id="identifier"
          label="Registered Email Address"
          type="email"
          placeholder="e.g. emerita@example.com"
          autoComplete="email"
          icon={<MailIcon />}
          hint="We'll send a single-use verification code to your registered admin email."
          error={error}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          onFocus={() => setError(null)}
          onBlur={() => {
            const value = identifier.trim();
            if (value && !emailRgx.test(value)) {
              setError('Please enter a valid email address (e.g. emerita@example.com).');
            }
          }}
        />

        <button type="submit" className="btn" disabled={sending}>
          {sending ? 'Sending reset code...' : 'Send Reset Code'}
        </button>
      </form>

      <div className="footer-links">
        <BackLink to="/admin/login">Back to Login</BackLink>
        <Link to="/admin/verify-reset-code" className="code-link">Already have a verification code? Click here</Link>
      </div>
    </AuthShell>
  );
}
