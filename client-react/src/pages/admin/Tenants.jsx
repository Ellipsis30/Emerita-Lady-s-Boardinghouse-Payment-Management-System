import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { fmtDateShort, peso } from '../../lib/format.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/tenants.css';

const todayInput = () => new Date().toISOString().slice(0, 10);

const ActionIcon = ({ children, size = 15 }) => (
  <svg
    className="btn-icon"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const ACTION_ICONS = {
  plus: (
    <>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  edit: (
    <>
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </>
  ),
  swap: (
    <>
      <polyline points="17 1 21 5 17 9" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <polyline points="7 23 3 19 7 15" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </>
  ),
  userCheck: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <polyline points="17 11 19 13 23 9" />
    </>
  ),
  userX: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <line x1="18" y1="8" x2="23" y2="13" />
      <line x1="23" y1="8" x2="18" y2="13" />
    </>
  ),
  trash: (
    <>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </>
  ),
  check: <polyline points="20 6 9 17 4 12" />,
};

function plusMonths(months) {
  const now = new Date();
  const later = new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
  return `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
}

export default function AdminTenants() {
  const [alert, showAlert] = useAlert();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [tenants, setTenants] = useState(null);
  const [form, setForm] = useState(null); // add/edit tenant
  const [assign, setAssign] = useState(null); // assign/move unit
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setTenants(null);
    try {
      const params = new URLSearchParams({ search: search.trim(), status });
      const data = await apiFetch(`/api/landlady/tenants?${params}`);
      if (id === requestId.current) setTenants(data.tenants || []);
    } catch (err) {
      if (id !== requestId.current) return;
      setTenants([]);
      showAlert(err.message || 'Could not load tenant statuses.');
    }
  }, [search, status, showAlert]);

  // Debounce the search box; the filter select reloads immediately.
  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const openAdd = () =>
    setForm({ id: '', firstName: '', lastName: '', email: '', phone: '', password: '' });

  const openEdit = (tenant) =>
    setForm({
      id: tenant.id,
      firstName: tenant.firstName || '',
      lastName: tenant.lastName || '',
      email: tenant.email || '',
      phone: tenant.phone || '',
      password: '',
    });

  const submitForm = async (event) => {
    event.preventDefault();
    const { id, password, ...rest } = form;
    try {
      const data = id
        ? await apiFetch(`/api/landlady/tenants/${id}`, { method: 'PATCH', body: rest })
        : await apiFetch('/api/landlady/tenants', { method: 'POST', body: { ...rest, password } });
      setForm(null);
      await load();
      showAlert(data.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  };

  const openAssign = async (tenant) => {
    setAssign({
      tenant,
      units: null,
      unitId: '',
      startDate: todayInput(),
      endDate: plusMonths(6),
      rent: '',
      deposit: '',
    });
    try {
      const data = await apiFetch('/api/landlady/units');
      const units = (data.units || []).filter((u) => u.status === 'available');
      const first = units[0];
      setAssign({
        tenant,
        units,
        unitId: first?.id || '',
        startDate: todayInput(),
        endDate: plusMonths(6),
        rent: first?.monthlyRent ?? '',
        deposit: first?.monthlyRent ?? '',
      });
    } catch (err) {
      setAssign((prev) => ({ ...prev, units: [] }));
      showAlert(err.message);
    }
  };

  const pickUnit = (unitId) => {
    const unit = assign.units?.find((u) => u.id === unitId);
    setAssign((prev) => ({
      ...prev,
      unitId,
      rent: unit ? unit.monthlyRent : prev.rent,
      deposit: unit ? unit.monthlyRent : prev.deposit,
    }));
  };

  const submitAssign = async (event) => {
    event.preventDefault();
    if (!assign.unitId) {
      showAlert('Choose an available unit.');
      return;
    }
    try {
      const data = await apiFetch(`/api/landlady/tenants/${assign.tenant.id}/unit`, {
        method: 'PUT',
        body: {
          unitId: assign.unitId,
          startDate: assign.startDate,
          endDate: assign.endDate,
          monthlyRent: Number(assign.rent),
          deposit: Number(assign.deposit),
        },
      });
      setAssign(null);
      await load();
      showAlert(data.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  };

  const deactivate = async (tenant) => {
    const reason = window.prompt(`Deactivate ${tenant.name}? Optional reason:`, '');
    if (reason === null) return;
    try {
      let data;
      try {
        data = await apiFetch(`/api/landlady/tenants/${tenant.id}/deactivate`, {
          method: 'PATCH',
          body: { reason },
        });
      } catch (err) {
        if (!err.data?.requiresReleaseUnit) throw err;
        const unitText = err.data.unitNumber ? `Unit ${err.data.unitNumber}` : 'Their unit';
        if (!window.confirm(`${unitText} is still assigned. End the stay and free the unit?`)) return;
        data = await apiFetch(`/api/landlady/tenants/${tenant.id}/deactivate`, {
          method: 'PATCH',
          body: { reason, releaseUnit: true },
        });
      }
      await load();
      showAlert(data.warning ? `${data.message} ${data.warning}` : data.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  };

  const reactivate = async (tenant) => {
    if (!window.confirm(`Reactivate ${tenant.name}?`)) return;
    try {
      const data = await apiFetch(`/api/landlady/tenants/${tenant.id}/reactivate`, { method: 'PATCH' });
      await load();
      showAlert(data.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  };

  const remove = async (tenant) => {
    if (!window.confirm(`Permanently delete ${tenant.name}? This cannot be undone.`)) return;
    try {
      let data;
      try {
        data = await apiFetch(`/api/landlady/tenants/${tenant.id}`, { method: 'DELETE' });
      } catch (err) {
        if (!err.data?.requiresForce) throw err;
        const counts = err.data.counts || {};
        const confirmed = window.confirm(
          `${tenant.name} has ${counts.bills || 0} bill(s) and ${counts.payments || 0} payment(s).\n\n` +
            'Deleting erases that financial history permanently. Delete anyway?'
        );
        if (!confirmed) return;
        data = await apiFetch(`/api/landlady/tenants/${tenant.id}?force=true`, { method: 'DELETE' });
      }
      await load();
      showAlert(data.message, true);
    } catch (err) {
      showAlert(err.message);
    }
  };

  return (
    <div className="admin-tenants">
      <div className="page-heading">
        <div>
          <h1>Tenant overview</h1>
          <p className="subheading">
            Search tenants, manage their records, and review their assigned unit and latest billing status.
          </p>
        </div>
        <button className="btn-action btn-primary" type="button" onClick={openAdd} title="Add a new tenant">
          <ActionIcon size={16}>{ACTION_ICONS.plus}</ActionIcon>
          <span>Add tenant</span>
        </button>
      </div>

      {alert && (
        <div className={`alert${alert.success ? ' success' : ''}`} role="alert">
          {alert.message}
        </div>
      )}

      <section className="filters" aria-label="Tenant filters">
        <div>
          <label htmlFor="search">Search by tenant or unit</label>
          <input
            id="search"
            type="search"
            maxLength={120}
            placeholder="Name, email, or unit"
            autoComplete="off"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="status-filter">Billing status</label>
          <select id="status-filter" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="overdue">Overdue</option>
            <option value="cut-off">Cut-off</option>
            <option value="no-bill">No current bill</option>
          </select>
        </div>
      </section>

      <div className="result-count" aria-live="polite">
        {tenants && `${tenants.length} tenant${tenants.length === 1 ? '' : 's'}`}
      </div>
      {tenants === null && <div className="state" role="status">Loading tenant statuses…</div>}
      {tenants?.length === 0 && (
        <div className="state">No tenants match your search or status filter.</div>
      )}

      {tenants && tenants.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Tenant</th>
                <th scope="col">Assigned unit</th>
                <th scope="col">Record</th>
                <th scope="col">Bill status</th>
                <th scope="col">Due date</th>
                <th scope="col">Amount due</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((tenant) => (
                <tr key={tenant.id}>
                  <td>
                    <span className="tenant-name">{tenant.name}</span>
                    <span className="tenant-email">{tenant.email}</span>
                  </td>
                  <td>
                    {tenant.unit ? (
                      <>
                        {tenant.unit.unitNumber}
                        {tenant.unit.roomType && <span className="secondary">{tenant.unit.roomType}</span>}
                      </>
                    ) : (
                      'Not assigned'
                    )}
                  </td>
                  <td>
                    <span className={`status ${tenant.isActive === false ? 'inactive' : 'active'}`}>
                      {tenant.isActive === false ? 'Deactivated' : 'Active'}
                    </span>
                  </td>
                  <td>
                    <span className={`status ${tenant.billStatus}`}>
                      {tenant.billStatus === 'no-bill' ? 'No current bill' : tenant.billStatus}
                    </span>
                  </td>
                  <td>{fmtDateShort(tenant.dueDate)}</td>
                  <td>{tenant.amountDue === null ? '—' : peso(tenant.amountDue)}</td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="btn-action btn-outline btn-sm btn-collapsible"
                        type="button"
                        title={`Edit ${tenant.name}`}
                        aria-label={`Edit ${tenant.name}`}
                        onClick={() => openEdit(tenant)}
                      >
                        <ActionIcon size={14}>{ACTION_ICONS.edit}</ActionIcon>
                        <span className="btn-label">Edit</span>
                      </button>
                      <button
                        className="btn-action btn-outline btn-sm btn-collapsible"
                        type="button"
                        title={tenant.unit ? `Move ${tenant.name}'s unit` : `Assign unit to ${tenant.name}`}
                        aria-label={tenant.unit ? `Move ${tenant.name}'s unit` : `Assign unit to ${tenant.name}`}
                        onClick={() => openAssign(tenant)}
                      >
                        <ActionIcon size={14}>{ACTION_ICONS.swap}</ActionIcon>
                        <span className="btn-label">{tenant.unit ? 'Move unit' : 'Assign unit'}</span>
                      </button>
                      {tenant.isActive === false ? (
                        <button
                          className="btn-action btn-positive btn-sm btn-collapsible"
                          type="button"
                          title={`Reactivate ${tenant.name}`}
                          aria-label={`Reactivate ${tenant.name}`}
                          onClick={() => reactivate(tenant)}
                        >
                          <ActionIcon size={14}>{ACTION_ICONS.userCheck}</ActionIcon>
                          <span className="btn-label">Reactivate</span>
                        </button>
                      ) : (
                        <button
                          className="btn-action btn-danger btn-sm btn-collapsible"
                          type="button"
                          title={`Deactivate ${tenant.name}`}
                          aria-label={`Deactivate ${tenant.name}`}
                          onClick={() => deactivate(tenant)}
                        >
                          <ActionIcon size={14}>{ACTION_ICONS.userX}</ActionIcon>
                          <span className="btn-label">Deactivate</span>
                        </button>
                      )}
                      <button
                        className="btn-action btn-danger btn-sm btn-collapsible"
                        type="button"
                        title={`Delete ${tenant.name}`}
                        aria-label={`Delete ${tenant.name}`}
                        onClick={() => remove(tenant)}
                      >
                        <ActionIcon size={14}>{ACTION_ICONS.trash}</ActionIcon>
                        <span className="btn-label">Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <div
          className="modal-overlay show"
          onClick={(e) => e.target === e.currentTarget && setForm(null)}
        >
          <div className="modal-card">
            <div className="modal-title">{form.id ? 'Edit tenant' : 'Add tenant'}</div>
            <div className="modal-subtitle">
              {form.id
                ? `Update the contact details for ${form.firstName} ${form.lastName}`.trim()
                : 'Create a tenant record and share the temporary password.'}
            </div>

            <form onSubmit={submitForm}>
              <div className="form-group">
                <label htmlFor="tenant-first-name">First name</label>
                <input
                  id="tenant-first-name"
                  className="form-control"
                  maxLength={60}
                  required
                  value={form.firstName}
                  onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="tenant-last-name">Last name</label>
                <input
                  id="tenant-last-name"
                  className="form-control"
                  maxLength={60}
                  required
                  value={form.lastName}
                  onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="tenant-email">Email address</label>
                <input
                  id="tenant-email"
                  type="email"
                  className="form-control"
                  maxLength={120}
                  required
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="tenant-phone">Phone number (optional)</label>
                <input
                  id="tenant-phone"
                  type="tel"
                  className="form-control"
                  maxLength={20}
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                />
              </div>
              {!form.id && (
                <div className="form-group">
                  <label htmlFor="tenant-password">Temporary password</label>
                  <input
                    id="tenant-password"
                    type="text"
                    className="form-control"
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    required
                    value={form.password}
                    onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                  />
                  <div className="hint">
                    At least 8 characters. Share it with the tenant; they can change it after signing in.
                  </div>
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="btn-action btn-outline" onClick={() => setForm(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-action btn-primary">
                  <ActionIcon size={15}>{ACTION_ICONS.check}</ActionIcon>
                  <span>{form.id ? 'Save changes' : 'Create tenant'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assign && (
        <div
          className="modal-overlay show"
          onClick={(e) => e.target === e.currentTarget && setAssign(null)}
        >
          <div className="modal-card">
            <div className="modal-title">Assign or move room unit</div>
            <div className="modal-subtitle">Tenant: {assign.tenant.name}</div>

            <form onSubmit={submitAssign}>
              <div className="form-group">
                <label htmlFor="assign-unit-select">Choose available unit</label>
                <select
                  id="assign-unit-select"
                  className="form-control"
                  required
                  value={assign.unitId}
                  onChange={(e) => pickUnit(e.target.value)}
                >
                  {assign.units === null && <option value="">Loading available units…</option>}
                  {assign.units?.length === 0 && <option value="">No available units</option>}
                  {assign.units?.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.unitNumber} - {unit.roomType} (₱{Number(unit.monthlyRent).toLocaleString()}/mo)
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="assign-start-date">Lease start date</label>
                <input
                  type="date"
                  id="assign-start-date"
                  className="form-control"
                  required
                  value={assign.startDate}
                  onChange={(e) => setAssign((prev) => ({ ...prev, startDate: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="assign-end-date">Lease end date</label>
                <input
                  type="date"
                  id="assign-end-date"
                  className="form-control"
                  required
                  value={assign.endDate}
                  onChange={(e) => setAssign((prev) => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="assign-rent">Monthly rent (₱)</label>
                <input
                  type="number"
                  id="assign-rent"
                  className="form-control"
                  min="0"
                  step="0.01"
                  required
                  value={assign.rent}
                  onChange={(e) => setAssign((prev) => ({ ...prev, rent: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="assign-deposit">Security deposit (₱)</label>
                <input
                  type="number"
                  id="assign-deposit"
                  className="form-control"
                  min="0"
                  step="0.01"
                  required
                  value={assign.deposit}
                  onChange={(e) => setAssign((prev) => ({ ...prev, deposit: e.target.value }))}
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-action btn-outline" onClick={() => setAssign(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-action btn-primary">
                  <ActionIcon size={15}>{ACTION_ICONS.check}</ActionIcon>
                  <span>Save assignment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
