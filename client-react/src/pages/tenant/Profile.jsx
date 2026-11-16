import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';
import { fmtDate } from '../../lib/format.js';

const ALERT_STYLE = {
  display: 'block',
  background: '#fef2f2',
  color: '#991b1b',
  border: '1px solid #fecaca',
  padding: '10px 14px',
  borderRadius: 6,
  fontSize: 13,
  marginBottom: 14,
};

export default function Profile() {
  const { updateTenantUser } = useAuth();
  const showToast = useToast();

  const [profile, setProfile] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', currentPassword: '' });
  const [alert, setAlert] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/tenant/profile')
      .then((data) => {
        if (cancelled || !data) return;
        setProfile(data);
        setForm({
          firstName: data.firstName || '',
          lastName: data.lastName || '',
          email: data.email || '',
          phone: data.phone || '',
          currentPassword: '',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const openEdit = () => {
    setAlert('');
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setForm({
      firstName: profile?.firstName || '',
      lastName: profile?.lastName || '',
      email: profile?.email || '',
      phone: profile?.phone || '',
      currentPassword: '',
    });
    setAlert('');
  };

  const save = async () => {
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const email = form.email.trim();

    if (!firstName) return setAlert('First name cannot be empty.');
    if (!lastName) return setAlert('Last name cannot be empty.');
    if (!email) return setAlert('Please enter a valid email address.');

    setSaving(true);
    setAlert('');
    try {
      const data = await apiFetch('/api/tenant/profile', {
        method: 'PATCH',
        body: { firstName, lastName, email, phone: form.phone.trim(), currentPassword: form.currentPassword },
      });
      setProfile((prev) => ({ ...prev, ...data, firstName: data.firstName || firstName, lastName: data.lastName || lastName, email: data.email || email }));
      updateTenantUser({ firstName: data.firstName || firstName, lastName: data.lastName || lastName, email: data.email || email });
      setEditing(false);
      showToast('✓ Profile updated successfully.');
    } catch (err) {
      setAlert(err.message || 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const skeleton = (width) => <div className="skeleton" style={{ width, height: 18 }} />;

  return (
    <div className="page-card" style={{ maxWidth: 680 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>Tenant Information</h1>
        {!editing && (
          <button className="btn-outline" onClick={openEdit}>✏️ Edit Profile</button>
        )}
      </div>
      <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 20 }}>
        View and manage your account information and credentials
      </p>

      {!editing && (
        <div>
          <div className="billing-row">
            <span className="billing-label">First Name</span>
            <span className="billing-val">{profile ? profile.firstName || '—' : skeleton(120)}</span>
          </div>
          <div className="billing-row">
            <span className="billing-label">Last Name</span>
            <span className="billing-val">{profile ? profile.lastName || '—' : skeleton(120)}</span>
          </div>
          <div className="billing-row">
            <span className="billing-label">Email Address</span>
            <span className="billing-val">{profile ? profile.email || '—' : skeleton(180)}</span>
          </div>
          <div className="billing-row">
            <span className="billing-label">Phone Number</span>
            <span className="billing-val">{profile ? profile.phone || '—' : '—'}</span>
          </div>
          <div className="billing-row">
            <span className="billing-label">Member Since</span>
            <span className="billing-val">{profile ? (profile.memberSince ? fmtDate(profile.memberSince) : '—') : skeleton(140)}</span>
          </div>
          <div className="billing-row" style={{ borderBottom: 'none' }}>
            <span className="billing-label">Account Status</span>
            <span className="billing-val"><span className="badge paid">✓ Active</span></span>
          </div>
        </div>
      )}

      {editing && (
        <div style={{ marginTop: 16 }}>
          {alert && <div style={ALERT_STYLE}>{alert}</div>}

          <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <div className="profile-field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
              <label className="profile-label" htmlFor="edit-firstname">First Name</label>
              <input
                type="text"
                id="edit-firstname"
                className="profile-input"
                placeholder="e.g. Juan"
                autoFocus
                value={form.firstName}
                onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
              />
            </div>
            <div className="profile-field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
              <label className="profile-label" htmlFor="edit-lastname">Last Name</label>
              <input
                type="text"
                id="edit-lastname"
                className="profile-input"
                placeholder="e.g. Dela Cruz"
                value={form.lastName}
                onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
              />
            </div>
          </div>

          <div className="profile-field">
            <label className="profile-label" htmlFor="edit-email">Email Address</label>
            <input
              type="email"
              id="edit-email"
              className="profile-input"
              placeholder="e.g. juan@gmail.com"
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            />
          </div>

          <div className="profile-field">
            <label className="profile-label" htmlFor="edit-phone">
              Phone Number <span style={{ color: '#94a3b8', fontWeight: 400 }}>(optional, for reminders)</span>
            </label>
            <input
              type="tel"
              id="edit-phone"
              className="profile-input"
              placeholder="e.g. 0917 123 4567"
              value={form.phone}
              onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
            />
          </div>

          <div className="profile-field">
            <label className="profile-label" htmlFor="edit-current-pw">
              Current Password <span style={{ color: '#94a3b8', fontWeight: 400 }}>(required only when changing email)</span>
            </label>
            <input
              type="password"
              id="edit-current-pw"
              className="profile-input"
              placeholder="Enter your current password"
              value={form.currentPassword}
              onChange={(e) => setForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button className="btn-primary" style={{ flex: 1 }} onClick={save} disabled={saving}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
            <button className="btn-outline" style={{ flex: 1 }} onClick={cancelEdit}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
