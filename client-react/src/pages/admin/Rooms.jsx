import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { peso } from '../../lib/format.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/rooms.css';

const emptyForm = (roomTypes) => ({
  unitNumber: '',
  roomType: roomTypes[0] || 'Single',
  monthlyRent: '',
  floor: 1,
  capacity: 1,
  status: 'available',
  description: '',
});

export default function AdminRooms() {
  const [alert, showAlert] = useAlert();
  const [units, setUnits] = useState(null);
  const [roomTypes, setRoomTypes] = useState(['Single', 'Double', 'Bedspace', 'Deluxe']);
  const [statuses, setStatuses] = useState(['available', 'locked', 'occupied', 'maintenance']);
  const [modal, setModal] = useState(null); // { room, form }
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch('/api/landlady/units');
      setUnits(data.units || []);
      setRoomTypes(data.roomTypes || ['Single', 'Double', 'Bedspace', 'Deluxe']);
      setStatuses(data.statuses || ['available', 'locked', 'occupied', 'maintenance']);
    } catch (err) {
      setUnits([]);
      showAlert(err.message || 'Could not load rooms.');
    }
  }, [showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => setModal({ room: null, form: emptyForm(roomTypes) });

  const openEdit = (room) =>
    setModal({
      room,
      form: {
        unitNumber: room.unitNumber,
        roomType: room.roomType,
        monthlyRent: room.monthlyRent,
        floor: room.floor,
        capacity: room.capacity,
        status: room.status,
        description: room.description || '',
      },
    });

  const save = async (event) => {
    event.preventDefault();
    const { room, form } = modal;
    setSaving(true);
    try {
      const data = await apiFetch(room ? `/api/landlady/units/${room.id}` : '/api/landlady/units', {
        method: room ? 'PATCH' : 'POST',
        body: {
          unitNumber: form.unitNumber.trim(),
          roomType: form.roomType,
          monthlyRent: Number(form.monthlyRent),
          floor: Number(form.floor),
          capacity: Number(form.capacity),
          status: form.status,
          description: form.description.trim(),
        },
      });
      setModal(null);
      showAlert(data.message || 'Room saved.', true);
      await load();
    } catch (err) {
      showAlert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const removeRoom = async (room) => {
    if (!window.confirm(`Delete ${room.unitNumber}? This cannot be undone.`)) return;
    try {
      const data = await apiFetch(`/api/landlady/units/${room.id}`, { method: 'DELETE' });
      showAlert(data.message || 'Room deleted.', true);
      await load();
    } catch (err) {
      showAlert(err.message);
    }
  };

  const count = (status) => units?.filter((room) => room.status === status).length || 0;
  const addStatuses = statuses.filter((status) => status !== 'occupied');

  return (
    <div className="admin-rooms">
      <div className="page-heading">
        <div>
          <h1>Rooms</h1>
          <p className="subheading">
            Add a room whenever the boarding house expands. Occupied rooms keep their tenant until the tenant is moved out.
          </p>
        </div>
        <button type="button" className="btn-action btn-primary" onClick={openAdd}>
          + Add room
        </button>
      </div>

      {alert && (
        <div className={`alert${alert.success ? ' success' : ''}`} role="alert">
          {alert.message}
        </div>
      )}

      <section className="card" aria-labelledby="list-title">
        <div className="card-head">
          <div>
            <div className="card-title" id="list-title">All rooms</div>
            <div className="card-subtitle">
              {units === null ? (
                'Loading rooms…'
              ) : (
                <>
                  <span className="summary-chip"><strong>{units.length}</strong> total</span>
                  <span className="summary-chip"><strong>{count('available')}</strong> available</span>
                  <span className="summary-chip"><strong>{count('occupied')}</strong> occupied</span>
                  <span className="summary-chip"><strong>{count('maintenance')}</strong> maintenance</span>
                  <span className="summary-chip"><strong>{count('locked')}</strong> locked</span>
                </>
              )}
            </div>
          </div>
        </div>

        {units === null && <div className="state" role="status">Loading rooms…</div>}
        {units?.length === 0 && <div className="state">No rooms yet. Use “Add room” to create the first one.</div>}

        {units && units.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Room</th>
                  <th scope="col">Type</th>
                  <th scope="col">Floor</th>
                  <th scope="col">Monthly rent</th>
                  <th scope="col">Capacity</th>
                  <th scope="col">Status</th>
                  <th scope="col">Current tenant</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {units.map((room) => {
                  const occupied = room.status === 'occupied' || room.currentTenant;
                  return (
                    <tr key={room.id}>
                      <td>
                        <span className="room-name">{room.unitNumber}</span>
                        {room.description && <span className="room-desc">{room.description}</span>}
                      </td>
                      <td><span className="type-tag">{room.roomType}</span></td>
                      <td>{room.floor}</td>
                      <td className="rent">{peso(room.monthlyRent)}</td>
                      <td>{room.capacity}</td>
                      <td><span className={`status ${room.status}`}>{room.status}</span></td>
                      <td>
                        {room.currentTenant ? (
                          <span>{room.currentTenant.name}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn-action btn-ghost btn-small"
                            onClick={() => openEdit(room)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-action btn-danger btn-small"
                            disabled={occupied}
                            title={occupied ? 'Move the tenant out first' : undefined}
                            onClick={() => removeRoom(room)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modal && (
        <div
          className="modal-overlay show"
          onClick={(e) => e.target === e.currentTarget && setModal(null)}
        >
          <div className="modal-card">
            <div className="modal-title">{modal.room ? 'Edit room' : 'Add room'}</div>
            <div className="modal-subtitle">
              {modal.room
                ? `${modal.room.unitNumber} — ${
                    modal.room.currentTenant ? `occupied by ${modal.room.currentTenant.name}` : modal.room.status
                  }`
                : 'Create a room for the boarding house.'}
            </div>
            <form onSubmit={save}>
              <div className="form-grid">
                <div>
                  <label htmlFor="room-number">Room number</label>
                  <input
                    id="room-number"
                    maxLength={20}
                    required
                    autoComplete="off"
                    placeholder="e.g. Room 105"
                    value={modal.form.unitNumber}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, unitNumber: e.target.value } }))}
                  />
                </div>
                <div>
                  <label htmlFor="room-type">Room type</label>
                  <select
                    id="room-type"
                    value={modal.form.roomType}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, roomType: e.target.value } }))}
                  >
                    {roomTypes.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="room-rent">Monthly rent (₱)</label>
                  <input
                    id="room-rent"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="3500"
                    value={modal.form.monthlyRent}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, monthlyRent: e.target.value } }))}
                  />
                </div>
                <div>
                  <label htmlFor="room-floor">Floor</label>
                  <input
                    id="room-floor"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={modal.form.floor}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, floor: e.target.value } }))}
                  />
                </div>
                <div>
                  <label htmlFor="room-capacity">Capacity</label>
                  <input
                    id="room-capacity"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={modal.form.capacity}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, capacity: e.target.value } }))}
                  />
                </div>
                <div>
                  <label htmlFor="room-status">Status</label>
                  <select
                    id="room-status"
                    disabled={Boolean(modal.room?.currentTenant)}
                    value={modal.form.status}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, status: e.target.value } }))}
                  >
                    {(modal.room ? statuses : addStatuses).map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </div>
                <div className="wide">
                  <label htmlFor="room-description">Description (optional)</label>
                  <textarea
                    id="room-description"
                    maxLength={300}
                    placeholder="e.g. Corner room with private bathroom"
                    value={modal.form.description}
                    onChange={(e) => setModal((prev) => ({ ...prev, form: { ...prev.form, description: e.target.value } }))}
                  />
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-action btn-ghost" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-action btn-primary" disabled={saving}>
                  {modal.room ? 'Save changes' : 'Add room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
