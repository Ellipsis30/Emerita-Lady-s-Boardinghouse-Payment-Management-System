import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { Alert, BackLink, MailIcon, PasswordToggle, TextField, UserIcon } from '../../components/FormBits.jsx';
import '../../styles/tenant/register.css';

const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const pwRules = {
  length: (v) => v.length >= 6,
  letter: (v) => /[a-zA-Z]/.test(v),
  numOrSp: (v) => /[0-9]/.test(v) || /[^a-zA-Z0-9]/.test(v),
};

const validateName = (value, label) => {
  if (!value) return `${label} is required.`;
  if (value.length < 2) return `${label} must be at least 2 characters.`;
  if (!/^[a-zA-ZÀ-ÿ\s'\-]+$/.test(value)) return `${label} contains invalid characters.`;
  return null;
};

const validateEmail = (value) => {
  if (!value) return 'Email address is required.';
  if (!emailRgx.test(value)) return 'Enter a valid email address (e.g. juan@gmail.com).';
  return null;
};

const validatePassword = (value) => {
  if (!value) return 'Password is required.';
  if (!pwRules.length(value)) return 'Password must be at least 6 characters.';
  if (!pwRules.letter(value)) return 'Password must contain at least one letter.';
  if (!pwRules.numOrSp(value)) return 'Password must contain a number or special character.';
  return null;
};

const getStrength = (value) => {
  if (!value) return { score: 0, label: '', color: '' };
  const passed = [pwRules.length(value), pwRules.letter(value), pwRules.numOrSp(value)].filter(Boolean).length;
  if (passed === 1) return { score: 33, label: 'Weak', color: '#ef4444' };
  if (passed === 2) return { score: 66, label: 'Fair', color: '#f59e0b' };
  return { score: 100, label: 'Strong', color: '#10b981' };
};

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showMeter, setShowMeter] = useState(false);
  const [alert, setAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
  const clearError = (key) => setErrors((prev) => ({ ...prev, [key]: null }));

  const strength = getStrength(form.password);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const email = form.email.trim();

    const next = {
      firstName: validateName(firstName, 'First Name'),
      lastName: validateName(lastName, 'Last Name'),
      email: validateEmail(email),
      password: validatePassword(form.password),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    setAlert(null);
    try {
      const res = await fetch('/api/tenant/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, email, password: form.password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Registration failed');
      setAlert({ type: 'success', message: `${data.message} Redirecting to login…` });
      setTimeout(() => navigate(`/login?registered=${encodeURIComponent(email)}`), 1500);
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell wide>
      <div className="header">
        <h2>Create Account</h2>
        <p>Sign up to view your boarding records and pay dues.</p>
      </div>

      <Alert alert={alert} />

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-row">
          <TextField
            id="first-name"
            label="First Name"
            placeholder="First name"
            autoComplete="given-name"
            icon={<UserIcon />}
            error={errors.firstName}
            value={form.firstName}
            onChange={set('firstName')}
            onFocus={() => clearError('firstName')}
            onBlur={() => setErrors((prev) => ({ ...prev, firstName: validateName(form.firstName.trim(), 'First Name') }))}
          />
          <TextField
            id="last-name"
            label="Last Name"
            placeholder="Last name"
            autoComplete="family-name"
            icon={<UserIcon />}
            error={errors.lastName}
            value={form.lastName}
            onChange={set('lastName')}
            onFocus={() => clearError('lastName')}
            onBlur={() => setErrors((prev) => ({ ...prev, lastName: validateName(form.lastName.trim(), 'Last Name') }))}
          />
        </div>

        <TextField
          id="email"
          label="Email Address"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          icon={<MailIcon />}
          error={errors.email}
          value={form.email}
          onChange={set('email')}
          onFocus={() => clearError('email')}
          onBlur={() => setErrors((prev) => ({ ...prev, email: validateEmail(form.email.trim()) }))}
        />

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <div className="input-wrapper">
            <span className="input-icon-left">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              id="password"
              placeholder="At least 6 characters"
              className={`has-left-icon has-toggle${errors.password ? ' is-invalid' : ''}`}
              autoComplete="new-password"
              aria-describedby="password-error"
              value={form.password}
              onChange={set('password')}
              onFocus={() => {
                setShowMeter(true);
                clearError('password');
              }}
              onBlur={() => setErrors((prev) => ({ ...prev, password: validatePassword(form.password) }))}
            />
            <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
          </div>
          <div className={`field-error${errors.password ? ' visible' : ''}`} id="password-error" role="alert">
            <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span>{errors.password || ''}</span>
          </div>

          <div className={`strength-bar-wrap${showMeter ? ' visible' : ''}`}>
            <div className="strength-track">
              <div className="strength-fill" style={{ width: `${strength.score}%`, background: strength.color }} />
            </div>
            <div className="strength-label" style={{ color: strength.color }}>{strength.label}</div>
          </div>

          <ul className={`pw-reqs${showMeter ? ' visible' : ''}`}>
            <li className={pwRules.length(form.password) ? 'met' : ''}><span className="req-icon">{pwRules.length(form.password) ? '✓' : '○'}</span> At least 6 characters</li>
            <li className={pwRules.letter(form.password) ? 'met' : ''}><span className="req-icon">{pwRules.letter(form.password) ? '✓' : '○'}</span> Contains a letter (a–z, A–Z)</li>
            <li className={pwRules.numOrSp(form.password) ? 'met' : ''}><span className="req-icon">{pwRules.numOrSp(form.password) ? '✓' : '○'}</span> Contains a number (0–9) or special character</li>
          </ul>
        </div>

        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? 'Registering…' : 'Register Account'}
        </button>
      </form>

      <div className="footer-links">
        <BackLink to="/login">Already have an account? <strong>Log In</strong></BackLink>
      </div>
    </AuthShell>
  );
}
