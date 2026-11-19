import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/notifications.css';

const TYPE_LABELS = {
  reservation: 'Reservation',
  payment: 'Payment',
  cash_notice: 'Cash notice',
  bill_report: 'Bill report',
  reassign: 'Reassignment',
};

const when = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
};

export default function AdminNotifications() {
  const navigate = useNavigate();
  const [alert, showAlert] = useAlert();
  const [feed, setFeed] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setFeed(await apiFetch('/api/landlady/notifications'));
    } catch (err) {
      setFeed({ notifications: [], unreadCount: 0 });
      showAlert(err.message || 'Could not load notifications.');
    }
  }, [showAlert]);

  useEffect(() => {
    load();
  }, [load]);

  const openNotification = async (item) => {
    if (!item.read) {
      try {
        await apiFetch(`/api/landlady/notifications/${item.id}/read`, { method: 'PATCH' });
      } catch {
        /* still navigate: the destination matters more than the read mark */
      }
    }
    navigate(item.link);
  };

  const markAll = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/landlady/notifications/read-all', { method: 'POST' });
      await load();
    } catch (err) {
      showAlert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const items = feed?.notifications || [];
  const unread = feed?.unreadCount || 0;

  return (
    <div className="admin-notifications">
      <div className="page-heading">
        <div>
          <h1>Notifications</h1>
          <p className="subheading">
            Reservations, payments, cash notices, and bill reports sent by tenants. Click one to
            open the page it belongs to.
          </p>
        </div>
        <button
          type="button"
          className="btn-action"
          onClick={markAll}
          disabled={busy || unread === 0}
        >
          Mark all as read
        </button>
      </div>

      {alert && (
        <div className={`alert${alert.success ? ' success' : ''}`} role="alert">
          {alert.message}
        </div>
      )}

      <section className="card" aria-labelledby="notif-title">
        <div className="card-head">
          <div>
            <div className="card-title" id="notif-title">Recent activity</div>
            <div className="card-subtitle">{unread ? `${unread} unread` : 'Nothing unread'}</div>
          </div>
        </div>

        {feed === null && <div className="state" role="status">Loading notifications…</div>}
        {feed !== null && items.length === 0 && <div className="state">No notifications yet.</div>}

        <ul className="notif-list">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`notif-row${item.read ? '' : ' unread'}`}
                onClick={() => openNotification(item)}
              >
                <span className={`notif-type ${item.type}`}>
                  {TYPE_LABELS[item.type] || item.type}
                </span>
                <span className="notif-body">
                  <span className="notif-title">{item.title}</span>
                  <span className="notif-message">{item.message}</span>
                  <span className="notif-time">{when(item.createdAt)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
