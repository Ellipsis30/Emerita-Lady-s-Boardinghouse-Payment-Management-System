const { useEffect, useRef, useState } = React;

const API_URL = 'http://localhost:5000/api/tenant/auth/login';
const RECAPTCHA_SITE_KEY = '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI';

/* ─────────────────── Validation ─────────────────── */
// Requires: local@domain.tld — TLD must be 2+ alpha chars; rejects bare domains like user@gmail
const emailRgx = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

function validateIdentifier(value) {
    if (!value) return 'Email address is required.';
    if (!emailRgx.test(value)) return 'Enter a valid email address (e.g. juan@gmail.com).';
    return null;
}

function validatePassword(value) {
    if (!value) return 'Password is required.';
    return null;
}

/* ─────────────────── Small SVG pieces ─────────────────── */
const ErrorIcon = () => (
    <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor">
        <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z"
            clipRule="evenodd"
        />
    </svg>
);

const AlertIcon = ({ success }) =>
    success ? (
        <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
            <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
            />
        </svg>
    ) : (
        <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor">
            <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 002 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
            />
        </svg>
    );

const EyeIcon = ({ open }) => (
    <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        {open ? (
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
);

const initialField = { invalid: false, valid: false, message: '' };

/* ─────────────────── Component ─────────────────── */
function Login() {
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const [idField, setIdField] = useState(initialField);
    const [pwField, setPwField] = useState(initialField);
    const [captchaError, setCaptchaError] = useState(false);

    const [alert, setAlert] = useState(null); // { msg, success }
    const [loading, setLoading] = useState(false);

    const recaptchaRef = useRef(null);
    const widgetIdRef = useRef(null);

    /* Field state helpers (mirror the original show/clear/markValid functions) */
    const showError = (setter, message) => setter({ invalid: true, valid: false, message });
    const clearError = (setter) => setter((f) => ({ ...f, invalid: false }));
    const markValid = (setter) => setter({ invalid: false, valid: true, message: '' });

    /* ─── Auto-fill from register redirect ─── */
    useEffect(() => {
        const registeredEmail = new URLSearchParams(window.location.search).get('registered');
        if (registeredEmail) {
            setIdentifier(registeredEmail);
            setAlert({
                msg: 'Registration completed! Please enter your password to log in.',
                success: true,
            });
        }
    }, []);

    /* ─── Load + render reCAPTCHA ─── */
    useEffect(() => {
        const renderWidget = () => {
            if (!recaptchaRef.current || widgetIdRef.current !== null) return;
            if (!window.grecaptcha || !window.grecaptcha.render) return;
            try {
                widgetIdRef.current = window.grecaptcha.render(recaptchaRef.current, {
                    sitekey: RECAPTCHA_SITE_KEY,
                });
            } catch (e) {
                // Ignore if already rendered
            }
        };

        if (window.grecaptcha && window.grecaptcha.render) {
            renderWidget();
            return;
        }

        const timer = setInterval(() => {
            if (window.grecaptcha && window.grecaptcha.render) {
                clearInterval(timer);
                renderWidget();
            }
        }, 300);

        return () => clearInterval(timer);
    }, []);

    /* ─── Identifier handlers ─── */
    const handleIdentifierBlur = () => {
        const err = validateIdentifier(identifier.trim());
        if (err) showError(setIdField, err);
        else markValid(setIdField);
    };

    const handleIdentifierChange = (e) => {
        const value = e.target.value;
        setIdentifier(value);
        if (!validateIdentifier(value.trim())) markValid(setIdField);
    };

    /* ─── Password handlers ─── */
    const handlePasswordBlur = () => {
        const err = validatePassword(password);
        if (err) showError(setPwField, err);
        else markValid(setPwField);
    };

    /* ─── Submit handler ─── */
    const handleSubmit = async (e) => {
        e.preventDefault();

        const trimmedId = identifier.trim();
        let hasError = false;

        const idErr = validateIdentifier(trimmedId);
        if (idErr) {
            showError(setIdField, idErr);
            hasError = true;
        } else {
            markValid(setIdField);
        }

        const pwErr = validatePassword(password);
        if (pwErr) {
            showError(setPwField, pwErr);
            hasError = true;
        } else {
            markValid(setPwField);
        }

        const recaptchaToken =
            widgetIdRef.current !== null && window.grecaptcha
                ? window.grecaptcha.getResponse(widgetIdRef.current)
                : window.grecaptcha
                    ? window.grecaptcha.getResponse()
                    : '';

        if (!recaptchaToken) {
            setCaptchaError(true);
            hasError = true;
        } else {
            setCaptchaError(false);
        }

        if (hasError) return;

        setLoading(true);

        try {
            const res = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    identifier: trimmedId,
                    password,
                    recaptchaToken,
                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Login failed');

            if (data.cutoffNotice && data.cutoffNotice.show) {
                localStorage.setItem('tenant_cutoff_notice', JSON.stringify(data.cutoffNotice));
            } else if (data.cutoffNotice === null) {
                localStorage.setItem('tenant_cutoff_notice', JSON.stringify({ show: false }));
            }

            setAlert({
                msg: (data.message || 'Verification code sent') + ' Redirecting to verification…',
                success: true,
            });

            setTimeout(() => {
                window.location.href = `verify-code.html?identifier=${encodeURIComponent(trimmedId)}`;
            }, 1200);
        } catch (err) {
            setAlert({ msg: err.message, success: false });
        } finally {
            if (window.grecaptcha && widgetIdRef.current !== null) {
                try {
                    window.grecaptcha.reset(widgetIdRef.current);
                } catch (_) { }
            }
            setLoading(false);
        }
    };

    const inputClass = (field, extra = '') => {
        const parts = [];
        if (extra) parts.push(extra);
        if (field.invalid) parts.push('is-invalid');
        else if (field.valid) parts.push('is-valid');
        return parts.join(' ');
    };

    return (
        <div className="page-container">
            {/* Left Hero Panel */}
            <aside className="hero-panel" aria-label="Brand promotion">
                <div className="brand-title">EMERITA LADY'S BOARDINGHOUSE</div>
                <div className="hero-content">
                    <h1 className="hero-heading">
                        Simple payments,
                        <span className="highlight">peace of mind.</span>
                    </h1>
                    <p className="hero-description">
                        Track rent dues, view invoices, submit proof of payments, and receive
                        billing notices with zero hassle.
                    </p>
                </div>
                <div className="hero-footer">&copy; 2026 Emerita. All rights reserved.</div>
            </aside>

            {/* Right Form Panel */}
            <main className="form-panel">
                <div className="form-container">
                    <div className="header">
                        <h2>Welcome back</h2>
                        <p>Sign in to your tenant account to continue</p>
                    </div>

                    {alert && (
                        <div
                            className={`alert ${alert.success ? 'success' : 'error'}`}
                            role="alert"
                            aria-live="polite"
                        >
                            <AlertIcon success={alert.success} />
                            <span>{alert.msg}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} noValidate>
                        {/* Identifier */}
                        <div className="form-group">
                            <label htmlFor="identifier">Email Address</label>
                            <div className="input-wrapper">
                                <span className="input-icon input-icon-left">
                                    <svg
                                        width="18"
                                        height="18"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                                        <polyline points="22,6 12,13 2,6" />
                                    </svg>
                                </span>
                                <input
                                    type="text"
                                    id="identifier"
                                    placeholder="e.g. juan@gmail.com"
                                    autoComplete="username"
                                    aria-describedby="identifier-error"
                                    className={inputClass(idField, 'has-left-icon')}
                                    value={identifier}
                                    onChange={handleIdentifierChange}
                                    onFocus={() => clearError(setIdField)}
                                    onBlur={handleIdentifierBlur}
                                />
                            </div>
                            <div
                                className={`field-error${idField.invalid ? ' visible' : ''}`}
                                id="identifier-error"
                                role="alert"
                            >
                                <ErrorIcon />
                                <span>{idField.message}</span>
                            </div>
                        </div>

                        {/* Password */}
                        <div className="form-group">
                            <div className="label-row">
                                <label htmlFor="password">Password</label>
                                <a href="forgot-password.html" className="forgot-link">
                                    Forgot Password?
                                </a>
                            </div>
                            <div className="input-wrapper">
                                <span className="input-icon input-icon-left">
                                    <svg
                                        width="18"
                                        height="18"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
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
                                    className={inputClass(pwField, 'has-left-icon has-toggle')}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    onFocus={() => clearError(setPwField)}
                                    onBlur={handlePasswordBlur}
                                />
                                <button
                                    type="button"
                                    className="toggle-pw"
                                    aria-label="Toggle password visibility"
                                    tabIndex={-1}
                                    onClick={() => setShowPassword((s) => !s)}
                                >
                                    <EyeIcon open={showPassword} />
                                </button>
                            </div>
                            <div
                                className={`field-error${pwField.invalid ? ' visible' : ''}`}
                                id="password-error"
                                role="alert"
                            >
                                <ErrorIcon />
                                <span>{pwField.message}</span>
                            </div>
                        </div>

                        {/* reCAPTCHA */}
                        <div className="form-group" id="recaptcha-wrap">
                            <div ref={recaptchaRef}></div>
                            <div
                                className={`field-error${captchaError ? ' visible' : ''}`}
                                id="captcha-error"
                                role="alert"
                            >
                                <ErrorIcon />
                                <span>Please complete the reCAPTCHA verification.</span>
                            </div>
                        </div>

                        <button type="submit" id="btn-submit" className="btn" disabled={loading}>
                            {loading ? 'Verifying credentials…' : 'Log In'}
                        </button>
                    </form>

                    <div className="divider-text">OR CONTINUE WITH</div>

                    <button type="button" className="btn-google">
                        <svg className="google-icon" viewBox="0 0 24 24" width="18" height="18">
                            <path
                                fill="#4285F4"
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                                fill="#34A853"
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                                fill="#FBBC05"
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                            />
                            <path
                                fill="#EA4335"
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                            />
                        </svg>
                        <span>Google</span>
                    </button>

                    <div className="footer-links">
                        <span>
                            New here? <a href="register.html">Register here</a>
                        </span>
                        <a href="verify-code.html" className="verify-link">
                            Have a verification code already? Verify here
                        </a>
                    </div>
                </div>
            </main>
        </div>
    );
}

// ── Mount to DOM ─────────────────────────────────────────────────────────────
const rootElement = document.getElementById('root');
if (rootElement) {
    const root = ReactDOM.createRoot(rootElement);
    root.render(<Login />);
}