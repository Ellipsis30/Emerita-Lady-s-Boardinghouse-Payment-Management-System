import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from '../../components/AuthShell.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';
import { RECAPTCHA_SITE_KEY } from '../../lib/recaptcha.js';
import '../../styles/tenant/login.css';

const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

const validateIdentifier = (value) => {
  if (!value) return 'Email address is required.';
  if (!emailRgx.test(value)) return 'Enter a valid email address (e.g. juan@gmail.com).';
  return null;
};

const validatePassword = (value) => (value ? null : 'Password is required.');

const Alert = ({ alert }) => {
  if (!alert) return <div className="alert" />;
  const icon =
    alert.type === 'success' ? (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
      </svg>
    ) : (
      <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
    );
  return (
    <div className={`alert ${alert.type}`} role="alert">
      {icon}
      <span>{alert.message}</span>
    </div>
  );
};

const FieldError = ({ id, message }) =>
  message ? (
    <div className="field-error visible" id={`${id}-error`} role="alert">
      <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
      <span>{message}</span>
    </div>
  ) : (
    <div className="field-error" id={`${id}-error`} role="alert">
      <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
      <span />
    </div>
  );

export default function Login() {
  const navigate = useNavigate();
  const { loginTenant, loginAdmin } = useAuth();
  const [searchParams] = useSearchParams();
  const registeredEmail = searchParams.get('registered');

  const [identifier, setIdentifier] = useState(registeredEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(
    registeredEmail
      ? { type: 'success', message: 'Registration completed! Please enter your password to log in.' }
      : null
  );
  const [submitting, setSubmitting] = useState(false);

  const [recaptchaEnabled, setRecaptchaEnabled] = useState(false);
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState('');
  const captchaRef = useRef(null);

  const [googleClientId, setGoogleClientId] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(true);
  const [gsiRendered, setGsiRendered] = useState(false);
  const gsiRef = useRef(null);
  const googleCallbackRef = useRef(null);

  // ── reCAPTCHA status ──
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

  // ── reCAPTCHA widget (explicit render) ──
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

  // ── Google Sign-In ──
  const handleGoogleCredential = async (response) => {
    setAlert({ type: 'success', message: 'Signing in with Google…' });
    try {
      if (!response.credential) throw new Error('Google did not return a valid sign-in credential.');
      const res = await fetch('/api/tenant/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Google Sign-In failed.');
      loginTenant(data.token, data.tenant);
      setAlert({ type: 'success', message: 'Google Sign-In successful! Redirecting to dashboard…' });
      setTimeout(() => navigate('/dashboard', { replace: true }), 1000);
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
    }
  };
  googleCallbackRef.current = handleGoogleCredential;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/tenant/auth/google-config');
        if (!res.ok || cancelled) return;
        const cfg = await res.json();
        setGoogleEnabled(cfg.enabled !== false);
        if (cfg.enabled === false || !cfg.clientId) return;
        setGoogleClientId(cfg.clientId);

        if (!window.google?.accounts) {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            script.onload = resolve;
            script.onerror = () => reject(new Error('Could not load Google Sign-In.'));
            document.head.appendChild(script);
          });
        }
        if (cancelled || !window.google?.accounts || !gsiRef.current) return;

        window.google.accounts.id.initialize({
          client_id: cfg.clientId,
          callback: (response) => googleCallbackRef.current?.(response),
        });
        window.google.accounts.id.renderButton(gsiRef.current, {
          theme: 'outline',
          size: 'large',
          width: 380,
          text: 'continue_with',
          shape: 'rectangular',
        });
        setGsiRendered(true);
      } catch (err) {
        console.warn('[GOOGLE GSI INIT]', err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const triggerGoogleSignIn = () => {
    if (!googleEnabled) {
      setAlert({
        type: 'error',
        message: 'Google Sign-In is temporarily disabled by the administrator via technical settings.',
      });
      return;
    }
    if (googleClientId && window.google?.accounts) {
      window.google.accounts.id.prompt();
      return;
    }
    setAlert({
      type: 'error',
      message: 'Google Sign-In is unavailable. Check the server Client ID and its authorized JavaScript origin.',
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!recaptchaReady) {
      setAlert({ type: 'error', message: 'Unable to load login security settings. Please refresh the page and try again.' });
      return;
    }

    const value = identifier.trim();
    const nextErrors = {};
    const idErr = validateIdentifier(value);
    if (idErr) nextErrors.identifier = idErr;
    const pwErr = validatePassword(password);
    if (pwErr) nextErrors.password = pwErr;

    const recaptchaToken =
      recaptchaEnabled && typeof window.grecaptcha !== 'undefined' ? window.grecaptcha.getResponse() : '';
    if (recaptchaEnabled && !recaptchaToken) nextErrors.captcha = 'Please complete the reCAPTCHA verification.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setAlert(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value, password, recaptchaToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Login failed');

      // Admin accounts get a token straight away; tenants continue to the OTP step.
      if (data.portal === 'admin') {
        loginAdmin(data.token, data.landlady);
        setAlert({ type: 'success', message: `${data.message || 'Login successful!'} Redirecting to admin dashboard…` });
        setTimeout(() => navigate('/admin/dashboard', { replace: true }), 800);
        return;
      }

      if (data.cutoffNotice && data.cutoffNotice.show) {
        localStorage.setItem('tenant_cutoff_notice', JSON.stringify(data.cutoffNotice));
      } else if (data.cutoffNotice === null) {
        localStorage.setItem('tenant_cutoff_notice', JSON.stringify({ show: false }));
      }

      sessionStorage.setItem('pending_login_email', value);
      setAlert({ type: 'success', message: `${data.message} Redirecting to verification…` });
      setTimeout(() => navigate(`/verify-code?identifier=${encodeURIComponent(value)}`), 1200);
    } catch (err) {
      setAlert({ type: 'error', message: err.message });
    } finally {
      if (recaptchaEnabled && typeof window.grecaptcha !== 'undefined') window.grecaptcha.reset();
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div className="header">
        <h2>Welcome back!</h2>
        <p>Log in to your account</p>
      </div>

      <Alert alert={alert} />

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label htmlFor="identifier">Email Address</label>
          <div className="input-wrapper">
            <span className="input-icon input-icon-left">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
            </span>
            <input
              type="email"
              id="identifier"
              placeholder="example@gmail.com"
              autoComplete="email"
              aria-describedby="identifier-error"
              className={`has-left-icon${errors.identifier ? ' is-invalid' : ''}`}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              onFocus={() => setErrors((prev) => ({ ...prev, identifier: null }))}
              onBlur={() => {
                const err = validateIdentifier(identifier.trim());
                if (err) setErrors((prev) => ({ ...prev, identifier: err }));
              }}
            />
          </div>
          <FieldError id="identifier" message={errors.identifier} />
        </div>

        <div className="form-group">
          <div className="label-row">
            <label htmlFor="password">Password</label>
            <Link to="/forgot-password" className="forgot-link">Forgot Password?</Link>
          </div>
          <div className="input-wrapper">
            <span className="input-icon input-icon-left">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              id="password"
              placeholder="Enter your password"
              className={`has-left-icon has-toggle${errors.password ? ' is-invalid' : ''}`}
              autoComplete="current-password"
              aria-describedby="password-error"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={() => setErrors((prev) => ({ ...prev, password: null }))}
              onBlur={() => {
                const err = validatePassword(password);
                if (err) setErrors((prev) => ({ ...prev, password: err }));
              }}
            />
            <button
              type="button"
              className="toggle-pw"
              aria-label="Toggle password visibility"
              tabIndex={-1}
              onClick={() => setShowPassword((shown) => !shown)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {showPassword ? (
                  <>
                    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </>
                ) : (
                  <>
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          </div>
          <FieldError id="password" message={errors.password} />
        </div>

        {recaptchaEnabled && (
          <div className="form-group" id="recaptcha-wrap">
            <div ref={captchaRef} />
            {errors.captcha && (
              <div className="field-error visible" role="alert">
                <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                <span>{errors.captcha}</span>
              </div>
            )}
          </div>
        )}

        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? 'Verifying credentials…' : 'Log In'}
        </button>
      </form>

      <div className="divider-text">OR CONTINUE WITH</div>

      <div ref={gsiRef} style={{ display: gsiRendered ? 'flex' : 'none', marginBottom: 10, justifyContent: 'center' }} />
      {!gsiRendered && googleEnabled && (
        <button type="button" className="btn-google" onClick={triggerGoogleSignIn}>
          <svg className="google-icon" viewBox="0 0 24 24" width="18" height="18">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          <span>Sign in with Google</span>
        </button>
      )}

      <div className="footer-links">
        <span>New here? <Link to="/register">Register here</Link></span>
        <Link to="/verify-code" className="verify-link">Have a verification code already? Verify here</Link>
        <span>Admin account? <Link to="/admin/forgot-password">Reset password</Link></span>
      </div>
    </AuthShell>
  );
}
