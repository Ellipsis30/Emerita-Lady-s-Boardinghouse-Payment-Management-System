import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate } from '../../lib/format.js';
import '../../styles/tenant/profile.css';

const iconProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

const LockIcon = () => (
  <svg viewBox="0 0 24 24" {...iconProps}>
    <rect x="4" y="10" width="16" height="11" rx="2.5" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
);

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_NAME_LENGTH = 50;
const NAME_PATTERN = /^[\p{L} .'-]+$/u;
const PHONE_PATTERN = /^[0-9+\-() ]{7,20}$/;

const nameError = (value, label) => {
  if (value.length > MAX_NAME_LENGTH) return `${label} must be ${MAX_NAME_LENGTH} characters or fewer.`;
  if (!NAME_PATTERN.test(value)) {
    return `${label} can only contain letters, spaces, periods, hyphens, and apostrophes.`;
  }
  return '';
};

const initialsOf = (first, last) =>
  `${first?.[0] || ''}${last?.[0] || ''}`.toUpperCase() || 'T';

function Skeleton() {
  return (
    <div className="profile-page" aria-busy="true" aria-label="Loading profile">
      <section className="profile-hero">
        <div className="profile-avatar-block">
          <div className="profile-avatar skeleton" />
        </div>
        <div className="profile-identity">
          <div className="skeleton" style={{ width: 170, height: 22 }} />
          <div className="skeleton" style={{ width: 210, height: 13 }} />
        </div>
      </section>

      <section className="profile-details">
        <div className="profile-details-head">
          <div className="skeleton" style={{ width: 130, height: 15 }} />
        </div>
        <div className="profile-grid">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div className="profile-cell" key={i}>
              <div className="skeleton" style={{ width: 80, height: 10 }} />
              <div className="skeleton" style={{ width: 150, height: 15 }} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function Profile() {
  const { updateTenantUser } = useAuth();
  const showToast = useToast();
  const fileInput = useRef(null);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [alert, setAlert] = useState('');
  const [saving, setSaving] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    apiFetch('/api/tenant/profile')
      .then((data) => {
        if (cancelled || !data) return;
        setProfile(data);
        updateTenantUser({
          firstName: data.firstName,
          lastName: data.lastName,
          avatar: data.avatar || null,
        });
        setForm({
          firstName: data.firstName || '',
          lastName: data.lastName || '',
          phone: data.phone || '',
        });
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const openEdit = () => {
    setForm({
      firstName: profile?.firstName || '',
      lastName: profile?.lastName || '',
      phone: profile?.phone || '',
    });
    setAlert('');
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setAlert('');
  };

  const save = async () => {
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const phone = form.phone.trim();

    if (!firstName) return setAlert('First name cannot be empty.');
    if (!lastName) return setAlert('Last name cannot be empty.');

    const firstNameProblem = nameError(firstName, 'First name');
    if (firstNameProblem) return setAlert(firstNameProblem);
    const lastNameProblem = nameError(lastName, 'Last name');
    if (lastNameProblem) return setAlert(lastNameProblem);

    if (phone) {
      const digits = phone.replace(/\D/g, '');
      if (!PHONE_PATTERN.test(phone) || digits.length < 7 || digits.length > 15) {
        return setAlert('Enter a valid phone number (7–15 digits).');
      }
    }

    setSaving(true);
    setAlert('');
    try {
      const data = await apiFetch('/api/tenant/profile', {
        method: 'PATCH',
        body: { firstName, lastName, phone },
      });
      setProfile((prev) => ({ ...prev, ...data }));
      updateTenantUser({ firstName: data.firstName, lastName: data.lastName });
      setEditing(false);
      showToast('Profile updated.');
    } catch (err) {
      setAlert(err.message || 'Update failed. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      return setAlert('Choose a JPG, PNG, or WebP image.');
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return setAlert('That image is too large. Choose one under 2 MB.');
    }

    const body = new FormData();
    body.append('avatar', file);

    setUploading(true);
    setAlert('');
    try {
      const data = await apiFetch('/api/tenant/profile/avatar', { method: 'PATCH', body });
      setProfile((prev) => ({ ...prev, avatar: data.avatar }));
      setAvatarBroken(false);
      updateTenantUser({ avatar: data.avatar });
      showToast('Avatar updated.');
    } catch (err) {
      setAlert(err.message || 'Could not update your avatar.');
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <Skeleton />;

  if (loadError || !profile) {
    return (
      <div className="profile-page">
        <section className="profile-empty">
          <strong>Could not load your profile</strong>
          <p>Please check your connection and try again.</p>
          <button type="button" className="profile-btn primary" onClick={() => setReloadKey((n) => n + 1)}>
            Try again
          </button>
        </section>
      </div>
    );
  }

  const fullName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || profile.email;
  const initials = initialsOf(profile.firstName, profile.lastName);
  const isActive = profile.isActive !== false;
  const showAvatar = Boolean(profile.avatar) && !avatarBroken;

  return (
    <div className="profile-page">
      <section className="profile-hero">
        <div className="profile-avatar-block">
          <div className={`profile-avatar${uploading ? ' is-uploading' : ''}`}>
            {showAvatar ? (
              <img
                src={profile.avatar}
                alt={`${fullName}'s avatar`}
                onError={() => setAvatarBroken(true)}
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <button
            type="button"
            className="profile-avatar-link"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
          >
            {uploading ? 'Uploading…' : 'Edit avatar'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={AVATAR_TYPES.join(',')}
            onChange={uploadAvatar}
            hidden
          />
        </div>

        <div className="profile-identity">
          <span className="profile-eyebrow">Tenant account</span>
          <h1>{fullName}</h1>
          <p>{profile.email}</p>
        </div>

        <div className="profile-hero-actions">
          {editing ? (
            <>
              <button type="button" className="profile-btn ghost" onClick={cancelEdit} disabled={saving}>
                Cancel
              </button>
              <button type="button" className="profile-btn primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </>
          ) : (
            <button type="button" className="profile-btn primary" onClick={openEdit}>
              Edit profile
            </button>
          )}
        </div>
      </section>

      {alert && (
        <div className="profile-alert" role="alert">
          {alert}
        </div>
      )}

      <section className="profile-details" aria-labelledby="profile-details-title">
        <header className="profile-details-head">
          <div>
            <h2 id="profile-details-title">Account details</h2>
            <p>Your name and contact details. Email and member since are locked.</p>
          </div>
        </header>

        <div className="profile-grid">
          <div className="profile-cell">
            <span className="profile-cell-label" id="pf-first-label">First name</span>
            {editing ? (
              <input
                className="profile-cell-input"
                type="text"
                aria-labelledby="pf-first-label"
                autoFocus
                maxLength={MAX_NAME_LENGTH}
                value={form.firstName}
                disabled={saving}
                onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
              />
            ) : (
              <span className="profile-cell-value">{profile.firstName || '—'}</span>
            )}
          </div>

          <div className="profile-cell">
            <span className="profile-cell-label" id="pf-last-label">Last name</span>
            {editing ? (
              <input
                className="profile-cell-input"
                type="text"
                aria-labelledby="pf-last-label"
                maxLength={MAX_NAME_LENGTH}
                value={form.lastName}
                disabled={saving}
                onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
              />
            ) : (
              <span className="profile-cell-value">{profile.lastName || '—'}</span>
            )}
          </div>

          <div className="profile-cell">
            <span className="profile-cell-label">
              Email
              <span className="profile-lock" title="Email can't be changed" aria-label="Locked">
                <LockIcon />
              </span>
            </span>
            <span className="profile-cell-value">{profile.email}</span>
          </div>

          <div className="profile-cell">
            <span className="profile-cell-label" id="pf-phone-label">Phone number</span>
            {editing ? (
              <input
                className="profile-cell-input"
                type="tel"
                aria-labelledby="pf-phone-label"
                placeholder="e.g. 0917 123 4567"
                maxLength={20}
                value={form.phone}
                disabled={saving}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              />
            ) : (
              <span className={`profile-cell-value${profile.phone ? '' : ' is-empty'}`}>
                {profile.phone || 'Not provided'}
              </span>
            )}
          </div>

          <div className="profile-cell">
            <span className="profile-cell-label">
              Member since
              <span className="profile-lock" title="Set when your account was created" aria-label="Locked">
                <LockIcon />
              </span>
            </span>
            <span className="profile-cell-value">{fmtDate(profile.memberSince)}</span>
          </div>

          <div className="profile-cell">
            <span className="profile-cell-label">Account status</span>
            <span className={`profile-status${isActive ? '' : ' inactive'}`}>
              <span className="profile-status-dot" />
              {isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
