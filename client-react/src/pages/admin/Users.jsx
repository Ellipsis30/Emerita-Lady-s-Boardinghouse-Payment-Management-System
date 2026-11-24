import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/users.css';

const initials = (name) =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

function Checklist({ id, areas, selected, onChange }) {
  return (
    <div className="checklist" id={id}>
      {areas.map((area) => (
        <div className="check-item" key={area.key}>
          <input
            type="checkbox"
            id={`${id}-${area.key}`}
            value={area.key}
            checked={selected.includes(area.key)}
            onChange={(e) =>
              onChange(
                e.target.checked ? [...selected, area.key] : selected.filter((key) => key !== area.key)
              )
            }
          />
          <label htmlFor={`${id}-${area.key}`}>
            {area.label}
            <small>{area.description}</small>
          </label>
        </div>
      ))}
    </div>
  );
}

function RolePreview({ count, total, min }) {
  const isAdmin = count >= min;
  return (
    <div className={`role-preview ${isAdmin ? 'admin' : 'tenant'}`}>
      {isAdmin
        ? `Admin — ${count} of ${total} areas ticked`
        : `Tenant — ${count} of ${total} areas ticked (an admin needs ${min})`}
    </div>
  );
}

export default function AdminUsers() {
  const [alert, showAlert] = useAlert();
  const [areas, setAreas] = useState([]);
  const [min, setMin] = useState(5);
  const [admins, setAdmins] = useState(null);
  const [addPicked, setAddPicked] = useState([]);
  const [addForm, setAddForm] = useState({ fullName: '', email: '', password: '' });
  const [editing, setEditing] = useState(null); // { admin, picked }
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch('/api/admin/admins');
      const list = data.admins || [];
      setAreas(data.areas || []);
      setMin(data.minPermissions || 5);
      setAdmins(list);
      setAddPicked((current) =>
        current.length ? current : (data.areas || []).map((area) => area.key)
      );
    } catch (err) {
      setAdmins([]);
      showAlert(err.message || 'Could not load admin accounts.');
    }
  }, [showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const areaLabel = (key) => areas.find((area) => area.key === key)?.label || key;

  const createAccount = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const data = await apiFetch('/api/admin/admins', {
        method: 'POST',
        body: {
          fullName: addForm.fullName.trim(),
          email: addForm.email.trim(),
          password: addForm.password,
          permissions: addPicked,
        },
      });
      showAlert(data.message || 'Account created.', true);
      setAddForm({ fullName: '', email: '', password: '' });
      setAddPicked(areas.map((area) => area.key));
      await load();
    } catch (err) {
      showAlert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveAreas = async (id, permissions, confirmDemotion) =>
    apiFetch(`/api/admin/admins/${id}`, {
      method: 'PATCH',
      body: { permissions, confirmDemotion: Boolean(confirmDemotion) },
    });

  const submitAreas = async (event) => {
    event.preventDefault();
    if (!editing) return;
    const { admin, picked } = editing;
    setSaving(true);
    try {
      let data;
      try {
        data = await saveAreas(admin.id, picked, false);
      } catch (err) {
        if (err.status !== 409 || err.data?.code !== 'DEMOTION_CONFIRM_REQUIRED') throw err;
        if (!window.confirm(err.data.message)) return;
        data = await saveAreas(admin.id, picked, true);
      }
      setEditing(null);
      showAlert(data.message || 'Areas updated.', true);
      await load();
    } catch (err) {
      showAlert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (admin) => {
    const next = admin.accountStatus === 'active' ? 'inactive' : 'active';
    if (
      next === 'inactive' &&
      !window.confirm(`Disable ${admin.fullName}? They will be signed out and cannot log in until you enable them again.`)
    ) {
      return;
    }
    try {
      const data = await apiFetch(`/api/admin/admins/${admin.id}/status`, {
        method: 'PATCH',
        body: { accountStatus: next },
      });
      showAlert(data.message || 'Account status updated.', true);
      await load();
    } catch (err) {
      showAlert(err.message);
    }
  };

  const owners = admins?.filter((a) => a.role === 'owner').length || 0;
  const activeAdmins = admins?.filter((a) => a.role !== 'owner' && a.isAdmin).length || 0;
  const demoted = admins?.filter((a) => a.role !== 'owner' && !a.isAdmin).length || 0;

  return (
    <div className="admin-users">
      {alert && (
        <div className={`alert${alert.success ? ' success' : ''}`} role="alert">
          {alert.message}
        </div>
      )}

      <form className="user-create" onSubmit={createAccount}>
        <section className="card creator-card" aria-labelledby="add-title">
          <div className="creator-head">
            <span className="creator-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <line x1="19" y1="8" x2="19" y2="14" />
                <line x1="22" y1="11" x2="16" y2="11" />
              </svg>
            </span>
            <span className="rule-pill">{min} of {areas.length} areas = admin</span>
          </div>

          <div className="card-title" id="add-title">Add an account</div>
          <p className="card-subtitle">
            {min} or more areas creates an admin. Fewer than {min} creates a tenant account.
          </p>

          <div className="field-stack">
            <div>
              <label htmlFor="add-name">Full name</label>
              <input
                id="add-name"
                maxLength={80}
                required
                autoComplete="off"
                placeholder="e.g. Maria Cruz"
                value={addForm.fullName}
                onChange={(e) => setAddForm((prev) => ({ ...prev, fullName: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="add-email">Email address</label>
              <input
                id="add-email"
                type="email"
                maxLength={120}
                required
                autoComplete="off"
                placeholder="maria@example.com"
                value={addForm.email}
                onChange={(e) => setAddForm((prev) => ({ ...prev, email: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="add-password">Temporary password</label>
              <input
                id="add-password"
                type="text"
                minLength={8}
                maxLength={72}
                required
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={addForm.password}
                onChange={(e) => setAddForm((prev) => ({ ...prev, password: e.target.value }))}
              />
            </div>
          </div>

          <RolePreview count={addPicked.length} total={areas.length} min={min} />

          <button type="submit" className="btn-action btn-primary btn-create" disabled={saving}>
            {saving ? 'Creating…' : 'Create account'}
          </button>
        </section>

        <section className="card areas-card" aria-labelledby="areas-title">
          <div className="card-head">
            <div className="card-title" id="areas-title">Functional areas</div>
            <span className="count-pill">{addPicked.length} / {areas.length}</span>
          </div>
          <p className="card-subtitle">Tick every section this account may open.</p>
          <Checklist id="add-checklist" areas={areas} selected={addPicked} onChange={setAddPicked} />
        </section>
      </form>

      <section className="card accounts-card" aria-labelledby="list-title">
        <div className="card-head">
          <div>
            <div className="card-title" id="list-title">Admin accounts</div>
            <div className="card-subtitle">Only the owner can change roles, areas, or account status.</div>
          </div>
          {admins !== null && (
            <div className="summary-row">
              <span className="summary-chip"><strong>{admins.length}</strong> total</span>
              <span className="summary-chip"><strong>{owners}</strong> owner</span>
              <span className="summary-chip"><strong>{activeAdmins}</strong> admin</span>
              <span className="summary-chip"><strong>{demoted}</strong> demoted</span>
            </div>
          )}
        </div>

        {admins === null && <div className="state" role="status">Loading admin accounts…</div>}
        {admins?.length === 0 && <div className="state">No accounts yet. Add the first one above.</div>}

        {admins && admins.length > 0 && (
          <div className="account-list">
            {admins.map((admin) => {
              const isOwner = admin.role === 'owner';
              const roleClass = isOwner ? 'owner' : admin.isAdmin ? 'admin' : 'tenant';
              const roleLabel = isOwner ? 'Owner' : admin.isAdmin ? 'Admin' : 'Tenant';
              const statusLabel = isOwner || admin.isAdmin ? admin.accountStatus : 'demoted';
              return (
                <article className="account-row" key={admin.id}>
                  <span className="avatar" aria-hidden="true">{initials(admin.fullName)}</span>

                  <div className="account-main">
                    <div className="account-name-line">
                      <span className="admin-name">{admin.fullName}</span>
                      <span className={`role-badge ${roleClass}`}>{roleLabel}</span>
                      <span className={`status ${admin.accountStatus === 'active' ? 'active' : 'inactive'}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <span className="admin-email">{admin.email}</span>
                    <div className="area-tags">
                      {isOwner ? (
                        <span className="area-tag">All areas</span>
                      ) : admin.permissions.length ? (
                        admin.permissions.map((key) => (
                          <span className="area-tag" key={key}>{areaLabel(key)}</span>
                        ))
                      ) : (
                        <span className="area-tag none">None</span>
                      )}
                    </div>
                  </div>

                  {!isOwner && (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-action btn-primary btn-small"
                        onClick={() => setEditing({ admin, picked: admin.permissions })}
                      >
                        Edit areas
                      </button>
                      {admin.isAdmin && (
                        <button
                          type="button"
                          className={`btn-action btn-small ${
                            admin.accountStatus === 'active' ? 'btn-danger' : 'btn-ghost'
                          }`}
                          onClick={() => toggleStatus(admin)}
                        >
                          {admin.accountStatus === 'active' ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {editing && (
        <div
          className="modal-overlay show"
          onClick={(e) => e.target === e.currentTarget && setEditing(null)}
        >
          <div className="modal-card">
            <div className="modal-title">Edit admin areas</div>
            <div className="modal-subtitle">
              {editing.admin.fullName} — {editing.admin.email}
            </div>
            <form onSubmit={submitAreas}>
              <Checklist
                id="edit-checklist"
                areas={areas}
                selected={editing.picked}
                onChange={(picked) => setEditing((prev) => ({ ...prev, picked }))}
              />
              <RolePreview count={editing.picked.length} total={areas.length} min={min} />
              <div className="modal-actions">
                <button type="button" className="btn-action btn-ghost" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-action btn-primary" disabled={saving}>
                  Save areas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
