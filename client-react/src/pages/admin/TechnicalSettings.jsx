import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, getAdminToken } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/technical-settings.css';

const FLAG_DESCRIPTIONS = {
  reservation: 'Room reservation requests and their status updates.',
  qr_payment: 'Dynamic QR generation, payment polling, and demo confirmations.',
  cash_notice: 'Cash payment intentions and notice submissions.',
  digital_payment: 'Digital payment screenshots and receipt proof uploads.',
  receipt_history: 'Tenant receipt history and downloadable receipts.',
  tenant_notifications: 'Tenant notification records and the notifications page.',
  recaptcha: 'Google reCAPTCHA v2 on login and signup. Off skips the challenge.',
  email_service: 'Gmail SMTP for bills, reminders, and account notices. Off logs mail to the terminal.',
  google_calendar: 'Pushes bills to Google Calendar. Off pauses calendar sync.',
  cloudinary: 'Cloud storage for QR codes and payment proofs. Off stores files on local disk.',
  ocr_space: 'Reads reference numbers from receipt screenshots. Off requires manual entry.',
  google_auth: 'Google Sign-In for tenants. Off leaves email and password sign-in only.',
  stripe: 'Card checkout sessions. Off returns a 503 and hides card payment.',
  openstreetmap: 'Map tiles on the landing page. Off shows a map-unavailable notice.',
};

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
      <div className={`api-desc${expanded ? ' expanded' : ''}`} ref={ref}>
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

// Credentials for one external API. Rendered only while its switch is OFF.
function CredentialForm({
  group,
  lockedReason,
  drafts,
  fieldErrors,
  actions,
  anyBusy,
  onDraft,
  onSave,
  onClear,
}) {
  const locked = Boolean(lockedReason);
  const groupAction = actions[group.key];
  const groupBusy = groupAction?.state === 'saving' || groupAction?.state === 'removing';
  const hasFieldError = group.fields.some((field) => fieldErrors[field.key]);

  return (
    <div className="api-config">
      <div className="api-config-head">
        <span className="api-config-title">Credentials</span>
        <span className={`api-config-state ${group.configured ? 'ok' : ''}`}>
          {group.configured ? 'Configured' : 'Not configured'}
        </span>
      </div>
      <p className="api-config-sub">{group.fallback}</p>

      {locked && <div className="api-lock">{lockedReason}</div>}

      <div className="api-fields">
        {group.fields.map((field) => {
          const sourceText =
            field.source === 'runtime' ? 'Saved at runtime' : field.source === 'env' ? 'From .env' : 'Not set';
          const previewText = field.secret && field.preview ? ` · ${field.preview}` : '';
          const fieldError = fieldErrors[field.key];
          const fieldAction = actions[field.key];
          const removing = fieldAction?.state === 'removing';
          return (
            <div className="api-field" key={field.key}>
              <label htmlFor={`env-${field.key}`}>
                {field.label}
                {field.required && <span className="api-required">Required</span>}
              </label>
              {field.multiline ? (
                <textarea
                  className={`api-input${fieldError ? ' invalid' : ''}`}
                  id={`env-${field.key}`}
                  aria-invalid={Boolean(fieldError)}
                  placeholder={field.secret ? field.preview || 'Not set' : field.placeholder || 'Not set'}
                  disabled={locked}
                  value={drafts[field.key] ?? ''}
                  onChange={(e) => onDraft(field, e.target.value)}
                />
              ) : (
                <input
                  className={`api-input${fieldError ? ' invalid' : ''}`}
                  id={`env-${field.key}`}
                  type={field.secret ? 'password' : 'text'}
                  autoComplete="off"
                  aria-invalid={Boolean(fieldError)}
                  placeholder={field.secret ? field.preview || 'Not set' : field.placeholder || 'Not set'}
                  disabled={locked}
                  value={drafts[field.key] ?? ''}
                  onChange={(e) => onDraft(field, e.target.value)}
                />
              )}
              <div className="api-meta">
                <span className="api-source">
                  {sourceText}
                  {previewText}
                </span>
                {field.source === 'runtime' && (
                  <button
                    type="button"
                    className="api-clear"
                    disabled={locked || anyBusy}
                    onClick={() => onClear(group, field)}
                  >
                    {removing && <span className="api-spinner" aria-hidden="true" />}
                    {removing ? 'Removing…' : 'Clear saved value'}
                  </button>
                )}
              </div>
              {field.hint && <div className="api-hint">{field.hint}</div>}
              {fieldError && (
                <div className="api-error" role="alert">
                  {fieldError}
                </div>
              )}
              {field.tokenSpec && !fieldError && <div className="api-hint">{field.tokenSpec.description}</div>}
              {fieldAction && fieldAction.state !== 'removing' && (
                <div className={`api-status ${fieldAction.state}`} role="status">
                  {fieldAction.message}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="api-config-footer">
        <button
          type="button"
          className="api-btn primary"
          disabled={locked || anyBusy || hasFieldError}
          onClick={() => onSave(group)}
        >
          {groupBusy && <span className="api-spinner" aria-hidden="true" />}
          {groupBusy ? 'Saving…' : 'Save credentials'}
        </button>
        {groupAction && !groupBusy && (
          <span className={`api-status ${groupAction.state}`} role="status">
            {groupAction.message}
          </span>
        )}
      </div>
    </div>
  );
}

export default function AdminTechnicalSettings() {
  const [alert, showAlert] = useAlert();
  const [flags, setFlags] = useState(null);
  const [groups, setGroups] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [actions, setActions] = useState({});
  const [approval, setApproval] = useState({ unlocked: false, pending: false, unlockedUntil: null });
  const unlockedRef = useRef(false);

  const applyGroups = useCallback((next) => {
    setGroups(next);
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

  // External APIs are the ones with a credential group, or the server label suffix.
  const isExternalFlag = (flag) =>
    /\(External API\)/i.test(flag.label || '') || Boolean(groups?.some((group) => group.flag === flag.key));

  const externalFlags = flags?.filter(isExternalFlag) ?? null;
  const internalFlags = flags?.filter((flag) => !isExternalFlag(flag)) ?? null;
  const groupForFlag = (key) => groups?.find((group) => group.flag === key);

  const lockedReason = approval.unlocked
    ? ''
    : 'External APIs are locked. Request developer approval above to edit credentials.';

  const toggleFlag = async (flag, next) => {
    const external = isExternalFlag(flag);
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
          message: 'Turn this API off above before editing its credentials.',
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
          message: 'Turn this API off above before editing its credentials.',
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

  const accessState = approval.unlocked ? 'unlocked' : approval.pending ? 'pending' : 'locked';
  const externalOn = externalFlags?.filter((flag) => flag.enabled).length ?? 0;
  const internalOn = internalFlags?.filter((flag) => flag.enabled).length ?? 0;
  const cleanLabel = (label) => String(label || '').replace(/\s*\(External API\)\s*$/i, '');

  return (
    <div className="admin-technical-settings">
      {alert && (
        <div className={`alert ${alert.success ? 'alert-success' : 'alert-error'}`} role="alert">
          <span>{alert.message}</span>
        </div>
      )}

      <section className={`card access-card ${accessState}`}>
        <div className="access-main">
          <span className="access-dot" aria-hidden="true" />
          <div className="access-copy">
            <div className="access-title">
              {approval.unlocked
                ? `External APIs unlocked${unlockedTime ? ` until ${unlockedTime}` : ''}`
                : approval.pending
                  ? 'Waiting for developer approval'
                  : 'External APIs locked'}
            </div>
            <p className="access-text">
              {approval.unlocked
                ? 'You can turn external APIs off and edit their credentials.'
                : approval.pending
                  ? 'This page unlocks automatically once the developer approves.'
                  : 'Turning an external API off or editing its credentials needs developer approval.'}
            </p>
          </div>
          <div className="access-actions">
            {approval.unlocked ? (
              <button type="button" className="api-btn" onClick={lockExternalApis}>
                Lock now
              </button>
            ) : approval.pending ? null : (
              <button type="button" className="api-btn primary" onClick={requestApproval}>
                Request approval
              </button>
            )}
          </div>
        </div>
        <p className="access-note">
          Turn off a switch below to reveal that API&rsquo;s credential form. Changes apply immediately.
        </p>
      </section>

      <section className="card" aria-labelledby="external-title">
        <div className="section-head">
          <div>
            <h2 id="external-title">External APIs</h2>
            <p>Third-party services. Turning one off stops outbound calls and uses the local fallback.</p>
          </div>
          {externalFlags && (
            <span className="section-count">
              {externalOn} of {externalFlags.length} on
            </span>
          )}
        </div>

        {externalFlags === null && <div className="loading-state">Loading external APIs…</div>}
        {externalFlags?.length === 0 && <div className="loading-state">No external APIs registered.</div>}

        <div className="api-list">
          {externalFlags?.map((flag) => {
            const group = groupForFlag(flag.key);
            return (
              <div className={`api-item${flag.enabled ? '' : ' is-off'}`} key={flag.key}>
                <div className="api-row">
                  <div className="api-info">
                    <div className="api-title">
                      <span>{cleanLabel(flag.label)}</span>
                      <code className="api-code">{flag.key}</code>
                    </div>
                    <FlagDesc text={FLAG_DESCRIPTIONS[flag.key] || 'Manages this API endpoint availability.'} />
                  </div>
                  <label className="api-switch" title={`Click to toggle ${cleanLabel(flag.label)}`}>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`Turn ${cleanLabel(flag.label)} ${flag.enabled ? 'off' : 'on'}`}
                      checked={flag.enabled}
                      onChange={(e) => toggleFlag(flag, e.target.checked)}
                    />
                    <span className="api-slider" />
                  </label>
                </div>

                {!flag.enabled && group && (
                  <CredentialForm
                    group={group}
                    lockedReason={lockedReason}
                    drafts={drafts}
                    fieldErrors={fieldErrors}
                    actions={actions}
                    anyBusy={anyBusy}
                    onDraft={updateDraft}
                    onSave={saveGroup}
                    onClear={clearEnvKey}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card" aria-labelledby="internal-title">
        <div className="section-head">
          <div>
            <h2 id="internal-title">Internal APIs</h2>
            <p>System endpoints for this boarding house. Off returns a clear disabled response.</p>
          </div>
          {internalFlags && (
            <span className="section-count">
              {internalOn} of {internalFlags.length} on
            </span>
          )}
        </div>

        {internalFlags === null && <div className="loading-state">Loading internal APIs…</div>}
        {internalFlags?.length === 0 && <div className="loading-state">No internal APIs registered.</div>}

        <div className="api-list">
          {internalFlags?.map((flag) => (
            <div className="api-item" key={flag.key}>
              <div className="api-row">
                <div className="api-info">
                  <div className="api-title">
                    <span>{flag.label}</span>
                    <code className="api-code">{flag.key}</code>
                  </div>
                  <FlagDesc text={FLAG_DESCRIPTIONS[flag.key] || 'Manages this API endpoint availability.'} />
                </div>
                <label className="api-switch" title={`Click to toggle ${flag.label}`}>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={`Turn ${flag.label} ${flag.enabled ? 'off' : 'on'}`}
                    checked={flag.enabled}
                    onChange={(e) => toggleFlag(flag, e.target.checked)}
                  />
                  <span className="api-slider" />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
