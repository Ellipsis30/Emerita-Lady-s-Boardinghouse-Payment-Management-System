import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { Alert, FieldError, MailIcon, PasswordToggle } from '../../components/FormBits.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';
import { RECAPTCHA_SITE_KEY } from '../../lib/recaptcha.js';
import '../../styles/tenant/login.css';
import '../../styles/admin/auth.css';

const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

const validateEmail = (value) => {
  if (!value) return 'Email address is required.';
  if (!emailRgx.test(value)) return 'Please enter a valid email address (e.g. emerita@example.com).';
  return null;
};

const validatePassword = (value) => (value ? null : 'Password is required.');

export default function AdminLogin() {
  const navigate = useNavigate();
  const { loginAdmin } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [recaptchaEnabled, setRecaptchaEnabled] = useState(false);
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState('');
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const captchaRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/public/recaptcha-status');
        if (!res.ok) throw new Error('Could not load reCAPTCHA status.');
        const status = await res.json();
        if (cancelled) return;
        setRecaptchaEnabled(status.enabled === true);
        setRecaptchaSiteKey(status.siteKey || RECAPTCHA_SITE_KEY);
        setRecaptchaReady(true);
      } catch (err) {
        if (cancelled) return;
        console.error('[RECAPTCHA STATUS]', err);
        setAlert({
          type: 'error',
          message: 'Unable to load login security settings. Please refresh the page and try again.',
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!recaptchaEnabled || !recaptchaSiteKey || !captchaRef.current) return;
    let cancelled = false;

    // api.js defines window.grecaptcha before .render exists, so wait for ready().
    const render = () => {
      if (cancelled || !captchaRef.current || captchaRef.current.childElementCount > 0) return;
      window.grecaptcha.render(captchaRef.current, { sitekey: recaptchaSiteKey });
    };
    const start = () => window.grecaptcha.ready(render);

    if (window.grecaptcha) {
      start();
      return () => {
        cancelled = true;
      };
    }

    let script = document.getElementById('recaptcha-script');
    if (!script) {
      script = document.createElement('script');
      script.id = 'recaptcha-script';
      script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onerror = () =>
        setAlert({ type: 'error', message: 'Could not load reCAPTCHA. Check your network and site key.' });
      document.head.appendChild(script);
    }
    script.addEventListener('load', start);
    return () => {
      cancelled = true;
      script.removeEventListener('load', start);
    };
  }, [recaptchaEnabled, recaptchaSiteKey]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!recaptchaReady) {
      setAlert({ type: 'error', message: 'Unable to load login security settings. Please refresh the page and try again.' });
      return;
    }

    const value = email.trim();
    const next = {
      email: validateEmail(value),
      password: validatePassword(password),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    const recaptchaToken =
      recaptchaEnabled && typeof window.grecaptcha !== 'undefined' ? window.grecaptcha.getResponse() : '';
    if (recaptchaEnabled && !recaptchaToken) {
      setAlert({ type: 'error', message: "Please complete the reCAPTCHA verification by checking 'I'm not a robot'." });
      return;
    }

    setSubmitting(true);
    setAlert(null);
    try {
      const res = await fetch('/api/landlady/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value, password, recaptchaToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Login failed');

      loginAdmin(data.token, data.landlady);
      setAlert({ type: 'success', message: `${data.message || 'Login successful!'} Redirecting to dashboard...` });
      setTimeout(() => navigate('/admin/dashboard', { replace: true }), 1000);
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
      if (recaptchaEnabled && typeof window.grecaptcha !== 'undefined') window.grecaptcha.reset();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell variant="admin">
      <div className="header">
        <h2>Welcome back!</h2>
        <p>Log in to access the landlady management portal</p>
      </div>

      <Alert alert={alert} />

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="email">Email Address</label>
          <div className="input-wrapper">
            <span className="input-icon-left"><MailIcon /></span>
            <input
              type="email"
              id="email"
              placeholder="e.g. emerita@example.com"
              autoComplete="email"
              aria-describedby="email-error"
              className={`has-left-icon${errors.email ? ' is-invalid' : ''}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={() => setErrors((prev) => ({ ...prev, email: null }))}
              onBlur={() => setErrors((prev) => ({ ...prev, email: validateEmail(email.trim()) }))}
            />
          </div>
          <FieldError id="email" message={errors.email} />
        </div>

        <div className="form-group">
          <div className="label-row">
            <label htmlFor="password">Password</label>
            <Link to="/admin/forgot-password" className="forgot-link">Forgot Password?</Link>
          </div>
          <div className="input-wrapper">
            <span className="input-icon-left">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              id="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-describedby="password-error"
              className={`has-left-icon has-toggle${errors.password ? ' is-invalid' : ''}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={() => setErrors((prev) => ({ ...prev, password: null }))}
              onBlur={() => setErrors((prev) => ({ ...prev, password: validatePassword(password) }))}
            />
            <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
          </div>
          <FieldError id="password" message={errors.password} />
        </div>

        {recaptchaEnabled && (
          <div className="form-group admin-recaptcha">
            <div ref={captchaRef} />
          </div>
        )}

        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? 'Authenticating...' : 'Log In to Dashboard'}
        </button>
      </form>

      <div className="footer-links">
        <span>Looking for tenant access? <Link to="/login">Switch to Tenant Login</Link></span>
      </div>
    </AuthShell>
  );
}
