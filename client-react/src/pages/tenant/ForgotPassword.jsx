import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { Alert, BackLink, MailIcon, TextField } from '../../components/FormBits.jsx';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [alert, setAlert] = useState(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const email = identifier.trim();
    setSending(true);
    setAlert(null);
    try {
      const res = await fetch('/api/tenant/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to process request');
      sessionStorage.setItem('pending_reset_email', email);
      setAlert({ type: 'success', message: data.message || 'Verification code has been sent to your email.' });
      setTimeout(() => navigate(`/verify-reset-code?email=${encodeURIComponent(email)}`), 1500);
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell>
      <div className="header">
        <h2>Forgot your password?</h2>
        <p>Enter your registered email address and we'll send you a reset code.</p>
      </div>

      <Alert alert={alert} />

      <form onSubmit={handleSubmit}>
        <TextField
          id="identifier"
          label="Registered Email Address"
          type="email"
          placeholder="Enter your email address"
          required
          icon={<MailIcon />}
          hint="We'll send a single-use verification code to your registered email."
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />

        <button type="submit" className="btn" disabled={sending}>
          {sending ? 'Sending reset token…' : 'Send Reset Code'}
        </button>
      </form>

      <div className="footer-links">
        <BackLink to="/login">Back to Login</BackLink>
        <Link to="/verify-reset-code" className="code-link">Already have a verification code? Click here</Link>
      </div>
    </AuthShell>
  );
}
