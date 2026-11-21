import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, getAdminToken } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/technical-settings.css';

const FLAG_DESCRIPTIONS = {
  reservation: 'Controls room reservation and reservation status APIs.',
  qr_payment: 'Controls dynamic QR code generation, polling, and demo payment confirmations.',
  cash_notice: 'Controls cash payment intention and notice submissions.',
  digital_payment: 'Controls digital payment screenshot / receipt proof uploads.',
  receipt_history: 'Controls tenant receipt history and downloadable receipts.',
  email_notifications: 'Controls outgoing email for bills, reminders, and account notices.',
  recaptcha: 'EXTERNAL API: Google reCAPTCHA v2 on the login and signup forms. When OFF, forms skip the challenge.',
  cloudinary: 'EXTERNAL API: Cloudinary file storage for QR codes and payment proofs. When OFF, uploads fall back to local storage.',
  ocr_space: 'EXTERNAL API: OCR.space receipt text extraction. When OFF, payment proofs are reviewed manually.',
  google_oauth: 'EXTERNAL API: Google Sign-In. When OFF, tenants can only sign in with email and password.',
  stripe: 'EXTERNAL API: Stripe Card Payment Gateway. When OFF, disables credit/debit card checkout sessions and returns a 503 Service Unavailable notice.',
  openstreetmap: 'EXTERNAL API: OpenStreetMap tile layer for the boardinghouse location map. When OFF, the landing page loads no Leaflet files or map tiles and shows a map-unavailable notice.',
};

const isExternal = (key) => (FLAG_DESCRIPTIONS[key] || '').startsWith('EXTERNAL API');

// Mirrors the server's token rules for instant feedback. The server remains
// authoritative; this only saves a round trip.
function validateEnvField(field, raw) {
  const text = String(raw ?? '');
  const value = text.trim();
  if (!value) return text ? 'This field cannot be blank.' : '';
  if (field.tokenSpec) {
    if (/\s/.test(value)) return 'Remove spaces from this value.';
    if (!new RegExp(field.tokenSpec.pattern).test(value)) return field.tokenSpec.description;
  }
  return '';
}

// /api/developer-approval is outside the /api/admin prefix, so apiFetch
// cannot infer the portal and the header has to be passed in.
const approvalFetch = (path, options = {}) =>
  apiFetch(path, {
    ...options,
    headers: { Authorization: `Bearer ${getAdminToken() || ''}` },
  });

function FlagDesc({ text }) {
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el) setOverflow(el.scrollHeight > el.clientHeight + 1);
  }, [text]);

  return (
    <>
      <div className={`switch-desc${expanded ? ' expanded' : ''}`} ref={ref}>
        {text}
      </div>
      {overflow && (
        <button type="button" className="desc-toggle" onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Less' : 'More'}
        </button>
      )}
    </>
  );
}

export default function AdminTechnicalSettings() {
  const [alert, showAlert] = useAlert();
  const [tab, setTab] = useState('flags');
  const [flags, setFlags] = useState(null);
  const [groups, setGroups] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [actions, setActions] = useState({});
  const [openGroup, setOpenGroup] = useState(null);
  const [approval, setApproval] = useState({ unlocked: false, pending: false, unlockedUntil: null });
  const unlockedRef = useRef(false);

  const applyGroups = useCallback((next) => {
    setGroups(next);
    setOpenGroup((current) =>
      current && next.some((group) => group.key === current) ? current : next[0]?.key ?? null
    );
    setDrafts(
      Object.fromEntries(
        next.flatMap((group) => group.fields.map((field) => [field.key, field.secret ? '' : field.value]))
      )
    );
  }, []);

  const loadFlags = useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/feature-flags');
      setFlags(data.flags || []);
    } catch (err) {
      setFlags([]);
      showAlert(`Failed to load technical settings: ${err.message}`);
    }
  }, [showAlert]);

  const loadEnvConfig = useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/env-config');
      applyGroups(data.groups || []);
    } catch (err) {
      setGroups([]);
      showAlert(`Failed to load environment configuration: ${err.message}`);
    }
  }, [applyGroups, showAlert]);

  const refreshApproval = useCallback(async () => {
    try {
      const data = await approvalFetch('/api/developer-approval/status');
      const wasUnlocked = unlockedRef.current;
      unlockedRef.current = Boolean(data.unlocked);
      setApproval(data);
      if (!wasUnlocked && data.unlocked) {
        showAlert('Developer approved. External APIs are unlocked.', true);
      }
    } catch {
      // Polling only; a failed poll keeps the last known state.
    }
  }, [showAlert]);

  useEffect(() => {
    refreshApproval();
    loadFlags();
    loadEnvConfig();
    // Poll so the page unlocks itself the moment the developer approves.
    const timer = setInterval(refreshApproval, 10000);
    return () => clearInterval(timer);
  }, [loadEnvConfig, loadFlags, refreshApproval]);

  const requestApproval = useCallback(async () => {
    try {
      const data = await approvalFetch('/api/developer-approval/request', { method: 'POST' });
      unlockedRef.current = Boolean(data.unlocked);
      setApproval(data);
      showAlert(
        data.emailSimulated
          ? 'Email is in mock mode, so nothing was sent. Open the approve link printed in the server terminal.'
          : data.message || 'Approval request sent to the developer.',
        true
      );
    } catch (err) {
      showAlert(`Approval request failed: ${err.message}`);
    }
  }, [showAlert]);

  const askForApproval = useCallback(
    (reason) => {
      if (approval.pending) {
        showAlert('Waiting for the developer to approve. This page updates automatically.');
        return;
      }
      if (!window.confirm(`${reason}\n\nRequest developer approval now?`)) return;
      requestApproval();
    },
    [approval.pending, requestApproval, showAlert]
  );

  const lockExternalApis = useCallback(async () => {
    try {
      const data = await approvalFetch('/api/developer-approval/lock', { method: 'POST' });
      unlockedRef.current = Boolean(data.unlocked);
      setApproval(data);
      showAlert('External APIs locked.', true);
    } catch (err) {
      showAlert(`Failed to lock: ${err.message}`);
    }
  }, [showAlert]);

  const flagEnabled = (key) => flags?.find((flag) => flag.key === key)?.enabled === true;

  const envLockReason = (group) => {
    if (!approval.unlocked) {
      return '🔒 External APIs are locked. Get developer approval in the Feature Flags tab before editing credentials.';
    }
    if (flagEnabled(group.flag)) {
      return `🔒 Turn OFF the ${group.label} switch in Feature Flags before editing these credentials.`;
    }
    return '';
  };

  const toggleFlag = async (flag, next) => {
    const external = isExternal(flag.key);
    if (!next && external && !approval.unlocked) {
      askForApproval(`Turning OFF ${flag.label} needs developer approval.`);
      return;
    }
    if (!next) {
      const effect = external
        ? 'All calls to this external API stop immediately. The system will use its local fallback or disable the dependent action until you turn it back ON.'
        : 'Dependent API endpoints will return a disabled response until you turn it back ON.';
      if (!window.confirm(`Turn OFF ${flag.label}?\n\n${effect}`)) return;
    }

    try {
      await apiFetch('/api/admin/feature-flags', {
        method: 'POST',
        body: { flag: flag.key, enabled: next },
      });
      setFlags((prev) => prev.map((item) => (item.key === flag.key ? { ...item, enabled: next } : item)));
      showAlert(
        `${flag.label} is now ${next ? 'ON' : 'OFF'}. ${
          external && !next ? 'External calls have stopped.' : 'Changes apply immediately.'
        }`,
        true
      );
    } catch (err) {
      if (err.data?.code === 'DEVELOPER_APPROVAL_REQUIRED') {
        askForApproval(err.message);
        return;
      }
      showAlert(`Failed to toggle: ${err.message}`);
    }
  };

  const saveEnvConfig = async (body, actionKey, busyText, doneText) => {
    setActions((prev) => ({ ...prev, [actionKey]: { state: 'saving', message: busyText } }));
    try {
      const data = await apiFetch('/api/admin/env-config', { method: 'PUT', body });
      applyGroups(data.groups || []);
      setActions((prev) => ({
        ...prev,
        [actionKey]: { state: 'saved', message: doneText || data.message || 'Saved and applied.' },
      }));
      return true;
    } catch (err) {
      if (err.data?.code === 'DEVELOPER_APPROVAL_REQUIRED') {
        askForApproval(err.message);
      }
      const message = err.status
        ? err.message || 'The server could not save this value.'
        : 'Network error. Check your connection and try again.';
      setActions((prev) => ({ ...prev, [actionKey]: { state: 'error', message } }));
      return false;
    }
  };

  const saveGroup = async (group) => {
    if (!approval.unlocked) {
      askForApproval('Editing external API credentials needs developer approval.');
      return;
    }
    if (flagEnabled(group.flag)) {
      setActions((prev) => ({
        ...prev,
        [group.key]: {
          state: 'error',
          message: `Turn OFF the ${group.label} switch in Feature Flags before editing its credentials.`,
        },
      }));
      return;
    }

    const errors = {};
    for (const field of group.fields) {
      const message = validateEnvField(field, drafts[field.key]);
      if (message) errors[field.key] = message;
    }
    if (Object.keys(errors).length) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      setActions((prev) => ({
        ...prev,
        [group.key]: { state: 'error', message: 'Fix the highlighted fields before saving.' },
      }));
      return;
    }

    const updates = {};
    for (const field of group.fields) {
      const value = String(drafts[field.key] ?? '').trim();
      if (field.secret) {
        if (value) updates[field.key] = value;
      } else if (value && value !== field.value) {
        updates[field.key] = value;
      }
    }
    if (!Object.keys(updates).length) {
      setActions((prev) => ({
        ...prev,
        [group.key]: { state: 'error', message: 'No changes to save in this group.' },
      }));
      return;
    }

    const saved = await saveEnvConfig({ updates }, group.key, 'Saving…', 'Saved and applied.');
    if (saved) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        for (const field of group.fields) delete next[field.key];
        return next;
      });
    }
  };

  const clearEnvKey = async (group, field) => {
    if (!approval.unlocked) {
      askForApproval('Editing external API credentials needs developer approval.');
      return;
    }
    if (flagEnabled(group.flag)) {
      setActions((prev) => ({
        ...prev,
        [field.key]: {
          state: 'error',
          message: `Turn OFF the ${group.label} switch in Feature Flags before editing its credentials.`,
        },
      }));
      return;
    }
    if (!window.confirm(`Clear the saved runtime value for ${field.label}?\n\nThe .env value (if any) becomes active again.`)) {
      return;
    }

    setActions((prev) => ({ ...prev, [field.key]: { state: 'removing', message: 'Removing…' } }));
    try {
      const data = await apiFetch('/api/admin/env-config', {
        method: 'PUT',
        body: { clear: [field.key] },
      });
      applyGroups(data.groups || []);
      setActions((prev) => ({
        ...prev,
        [field.key]: { state: 'removed', message: `Removed ${field.label}. The .env value (if any) is active again.` },
      }));
      setFieldErrors((prev) => ({ ...prev, [field.key]: '' }));
    } catch (err) {
      if (err.data?.code === 'DEVELOPER_APPROVAL_REQUIRED') {
        askForApproval(err.message);
      }
      const message = err.status
        ? err.message || 'The server could not remove this value.'
        : 'Network error. Check your connection and try again.';
      setActions((prev) => ({ ...prev, [field.key]: { state: 'error', message } }));
    }
  };

  const updateDraft = (field, value) => {
    setDrafts((prev) => ({ ...prev, [field.key]: value }));
    setFieldErrors((prev) => ({ ...prev, [field.key]: validateEnvField(field, value) }));
  };

  const unlockedTime = approval.unlockedUntil
    ? new Date(approval.unlockedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '';
  const anyBusy = Object.values(actions).some(
    (action) => action.state === 'saving' || action.state === 'removing'
  );

  return (
    <div className="admin-technical-settings">
      {alert && (
        <div className={`alert ${alert.success ? 'alert-success' : 'alert-error'}`} role="alert">
          <span>{alert.message}</span>
        </div>
      )}

      <div className="page-heading">
        <div>
          <h1>Technical Settings &amp; API Controls</h1>
          <div className="subheading">
            Toggle system modules and endpoints in real-time during demos or maintenance
          </div>
        </div>
        <div className="demo-badge">
          <span>⚡ Real-Time API Kill Switch</span>
        </div>
      </div>

      <div className={`approval-banner ${approval.unlocked ? 'unlocked' : approval.pending ? 'pending' : 'locked'}`}>
        {approval.unlocked ? (
          <>
            <span>
              🔓 External APIs unlocked{unlockedTime ? ` until ${unlockedTime}` : ''}. You can turn them OFF or edit
              their credentials.
            </span>
            <button type="button" className="env-btn" onClick={lockExternalApis}>
              Lock now
            </button>
          </>
        ) : approval.pending ? (
          <span>⏳ Waiting for the developer to approve external API changes. This page updates automatically.</span>
        ) : (
          <>
            <span>
              🔒 External APIs are locked. Turning one OFF or editing its credentials needs developer approval.
            </span>
            <button type="button" className="env-btn" onClick={requestApproval}>
              Request approval
            </button>
          </>
        )}
      </div>

      <div className="tabs" role="tablist" aria-label="Technical settings sections">
        <button
          type="button"
          className={`tab-btn${tab === 'flags' ? ' active' : ''}`}
          role="tab"
          aria-selected={tab === 'flags'}
          onClick={() => setTab('flags')}
        >
          Feature Flags
        </button>
        <button
          type="button"
          className={`tab-btn${tab === 'env' ? ' active' : ''}`}
          role="tab"
          aria-selected={tab === 'env'}
          onClick={() => setTab('env')}
        >
          Environment Configuration
        </button>
      </div>

      {tab === 'flags' && (
        <div className="tab-panel" role="tabpanel">
          <div className="card">
            <div className="card-title">
              <span>Feature Flags &amp; Service Endpoints</span>
            </div>
            <div className="card-subtitle">
              External API switches stop outbound calls to that service immediately. Where available, the system uses a
              local fallback; otherwise the dependent action is unavailable. Browser-side services such as the
              OpenStreetMap map stop loading on the next page load. Feature switches return a clear disabled response.
            </div>

            <div className="switches-grid" id="switches-container">
              {flags === null && <div className="loading-state">Loading system feature flags…</div>}
              {flags?.length === 0 && <div className="loading-state">No feature flags registered.</div>}
              {flags?.map((flag) => (
                <div className="switch-row" key={flag.key}>
                  <div className="switch-info">
                    <div className="switch-title">
                      {flag.label}
                      <span className="switch-code">{flag.key}</span>
                      <span className={`status-badge ${flag.enabled ? 'on' : 'off'}`}>
                        {flag.enabled ? 'Active (ON)' : 'Disabled (OFF)'}
                      </span>
                    </div>
                    <FlagDesc text={FLAG_DESCRIPTIONS[flag.key] || 'Manages this API endpoint availability.'} />
                  </div>
                  <label className="toggle-container" title={`Click to toggle ${flag.label}`}>
                    <input
                      type="checkbox"
                      checked={flag.enabled}
                      onChange={(e) => toggleFlag(flag, e.target.checked)}
                    />
                    <span className="slider" />
                  </label>
                </div>
              ))}
            </div>

            <div className="guide-box">
              <strong>💡 Demonstration Tip:</strong> Once the developer has approved external API changes, you can
              toggle any <strong>External API</strong> switch (e.g. <em>Stripe Card Gateway</em>, <em>Cloudinary</em>,{' '}
              <em>OCR.space</em>, or <em>Google Sign-In</em>) OFF in real-time, then attempt the corresponding action on
              the tenant portal to demonstrate instant kill-switch handling and graceful fallbacks.
            </div>
          </div>
        </div>
      )}

      {tab === 'env' && (
        <div className="tab-panel" role="tabpanel">
          <div className="card">
            <div className="card-title">
              <span>Environment Configuration</span>
            </div>
            <div className="card-subtitle">
              Manage external API credentials without editing <code>.env</code>. Saved values apply immediately and
              override <code>.env</code>; clearing a saved value falls back to <code>.env</code>. Secret values are
              masked and never sent back to the browser.{' '}
              <strong>
                Turn an external API switch OFF in Feature Flags before editing its credentials, and unlock external
                APIs with developer approval first.
              </strong>
            </div>

            <div className="switches-grid" id="env-config-container">
              {groups === null && <div className="loading-state">Loading environment configuration…</div>}
              {groups?.length === 0 && <div className="loading-state">No external API settings registered.</div>}
              {groups?.map((group) => {
                const locked = Boolean(envLockReason(group));
                const groupAction = actions[group.key];
                const groupBusy = groupAction?.state === 'saving' || groupAction?.state === 'removing';
                const hasFieldError = group.fields.some((field) => fieldErrors[field.key]);
                return (
                  <details
                    className="env-group"
                    key={group.key}
                    open={openGroup === group.key}
                    onToggle={(e) => {
                      if (e.currentTarget.open && openGroup !== group.key) setOpenGroup(group.key);
                    }}
                  >
                    <summary className="env-group-head">
                      <div>
                        <div className="env-group-title">{group.label}</div>
                        <div className="env-group-fallback">{group.fallback}</div>
                      </div>
                      <span className="env-group-tail">
                        <span className={`status-badge ${group.configured ? 'on' : 'off'}`}>
                          {group.configured ? 'Configured' : 'Fallback'}
                        </span>
                        <span className="env-chevron" aria-hidden="true" />
                      </span>
                    </summary>
                    <div className="env-group-body">
                      {locked && <div className="env-lock">{envLockReason(group)}</div>}
                      <div className="env-fields">
                        {group.fields.map((field) => {
                          const sourceText =
                            field.source === 'runtime'
                              ? 'Saved at runtime'
                              : field.source === 'env'
                                ? 'From .env'
                                : 'Not set';
                          const previewText = field.secret && field.preview ? ` · ${field.preview}` : '';
                          const fieldError = fieldErrors[field.key];
                          const fieldAction = actions[field.key];
                          const removing = fieldAction?.state === 'removing';
                          return (
                            <div className="env-field" key={field.key}>
                              <label htmlFor={`env-${field.key}`}>
                                {field.label}
                                {field.required && <span className="env-required">Required</span>}
                              </label>
                              {field.multiline ? (
                                <textarea
                                  className={`env-input${fieldError ? ' invalid' : ''}`}
                                  id={`env-${field.key}`}
                                  aria-invalid={Boolean(fieldError)}
                                  placeholder={field.secret ? field.preview || 'Not set' : field.placeholder || 'Not set'}
                                  disabled={locked}
                                  value={drafts[field.key] ?? ''}
                                  onChange={(e) => updateDraft(field, e.target.value)}
                                />
                              ) : (
                                <input
                                  className={`env-input${fieldError ? ' invalid' : ''}`}
                                  id={`env-${field.key}`}
                                  type={field.secret ? 'password' : 'text'}
                                  autoComplete="off"
                                  aria-invalid={Boolean(fieldError)}
                                  placeholder={field.secret ? field.preview || 'Not set' : field.placeholder || 'Not set'}
                                  disabled={locked}
                                  value={drafts[field.key] ?? ''}
                                  onChange={(e) => updateDraft(field, e.target.value)}
                                />
                              )}
                              <div className="env-field-meta">
                                <span className="env-source">
                                  {sourceText}
                                  {previewText}
                                </span>
                                {field.source === 'runtime' && (
                                  <button
                                    type="button"
                                    className="env-clear"
                                    disabled={locked || anyBusy}
                                    onClick={() => clearEnvKey(group, field)}
                                  >
                                    {removing && <span className="env-spinner" aria-hidden="true" />}
                                    {removing ? 'Removing…' : 'Clear saved value'}
                                  </button>
                                )}
                              </div>
                              {field.hint && <div className="env-hint">{field.hint}</div>}
                              {fieldError && <div className="env-field-error" role="alert">{fieldError}</div>}
                              {field.tokenSpec && !fieldError && (
                                <div className="env-hint">{field.tokenSpec.description}</div>
                              )}
                              {fieldAction && fieldAction.state !== 'removing' && (
                                <div className={`env-action-status ${fieldAction.state}`} role="status">
                                  {fieldAction.message}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="env-actions">
                        <button
                          type="button"
                          className="env-btn primary"
                          disabled={locked || anyBusy || hasFieldError}
                          onClick={() => saveGroup(group)}
                        >
                          {groupBusy && <span className="env-spinner" aria-hidden="true" />}
                          {groupBusy ? 'Saving…' : `Save ${group.label}`}
                        </button>
                        {groupAction && !groupBusy && (
                          <span className={`env-action-status ${groupAction.state}`} role="status">
                            {groupAction.message}
                          </span>
                        )}
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
