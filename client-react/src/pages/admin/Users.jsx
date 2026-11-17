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
      <div className="page-heading">
        <div>
          <h1>User Management</h1>
          <p className="subheading">
            Only the owner can add accounts and change what each admin can do. Tick at least {min} of the{' '}
            {areas.length} areas to keep an account as an admin.
          </p>
        </div>
        <span className="rule-badge">{min} of {areas.length} areas = admin</span>
      </div>

      {alert && (
        <div className={`alert${alert.success ? ' success' : ''}`} role="alert">
          {alert.message}
        </div>
      )}

      <section className="card" aria-labelledby="add-title">
        <div className="card-head">
          <div>
            <div className="card-title" id="add-title">Add an account</div>
            <div className="card-subtitle">
              An account with {min} or more areas becomes an admin. With {min - 1} or fewer it is created as a tenant instead.
            </div>
          </div>
        </div>

        <form onSubmit={createAccount}>
          <div className="form-grid">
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

          <label className="checklist-label">Admin functional areas</label>
          <Checklist id="add-checklist" areas={areas} selected={addPicked} onChange={setAddPicked} />

          <div className="form-footer">
            <RolePreview count={addPicked.length} total={areas.length} min={min} />
            <button type="submit" className="btn-action btn-primary" disabled={saving}>
              Create account
            </button>
          </div>
        </form>
      </section>

      <section className="card" aria-labelledby="list-title">
        <div className="card-head">
          <div>
            <div className="card-title" id="list-title">Admin accounts</div>
            <div className="card-subtitle">
              {admins === null ? (
                'Loading admin accounts…'
              ) : (
                <>
                  <span className="summary-chip"><strong>{admins.length}</strong> total</span>
                  <span className="summary-chip"><strong>{owners}</strong> owner</span>
                  <span className="summary-chip"><strong>{activeAdmins}</strong> admin</span>
                  <span className="summary-chip"><strong>{demoted}</strong> demoted</span>
                </>
              )}
            </div>
          </div>
        </div>

        {admins === null && <div className="state" role="status">Loading admin accounts…</div>}
        {admins?.length === 0 && <div className="state">No accounts yet. Add the first one above.</div>}

        {admins && admins.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Role</th>
                  <th scope="col">Areas</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((admin) => {
                  const isOwner = admin.role === 'owner';
                  const roleClass = isOwner ? 'owner' : admin.isAdmin ? 'admin' : 'tenant';
                  const roleLabel = isOwner ? 'Owner' : admin.isAdmin ? 'Admin' : 'Tenant';
                  const statusLabel = isOwner || admin.isAdmin ? admin.accountStatus : 'demoted';
                  return (
                    <tr key={admin.id}>
                      <td>
                        <div className="account-cell">
                          <span className="avatar" aria-hidden="true">{initials(admin.fullName)}</span>
                          <div>
                            <span className="admin-name">{admin.fullName}</span>
                            <span className="admin-email">{admin.email}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className={`role-badge ${roleClass}`}>{roleLabel}</span></td>
                      <td>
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
                      </td>
                      <td>
                        <span className={`status ${admin.accountStatus === 'active' ? 'active' : 'inactive'}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td>
                        {isOwner ? (
                          <span className="admin-email">Owner account</span>
                        ) : (
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn-action btn-ghost btn-small"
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
