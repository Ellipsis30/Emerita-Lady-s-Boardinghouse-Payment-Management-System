import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import useAlert from '../../lib/useAlert.js';
import '../../styles/admin/audit-log.css';

const PAGE_LIMIT = 25;

const formatStamp = (iso) =>
  iso ? new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function relativeTime(iso) {
  if (!iso) return '';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return '';
}

function Timestamp({ iso }) {
  return (
    <td className="timestamp" title={iso ? new Date(iso).toISOString() : ''}>
      {formatStamp(iso)}
      {relativeTime(iso) && <span className="ts-rel">{relativeTime(iso)}</span>}
    </td>
  );
}

function actionChipClass(action) {
  if (!action) return '';
  if (action.includes('login')) return 'login';
  if (action.includes('payment') && action.includes('approved')) return 'approved';
  if (action.includes('payment') && action.includes('rejected')) return 'rejected';
  if (action.includes('payment')) return 'payment';
  return '';
}

function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <button className="page-btn" type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Prev
      </button>
      <span className="page-info">
        Page {page} of {pages}
      </span>
      <button className="page-btn" type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </div>
  );
}

export default function AdminAuditLog() {
  const [alert, showAlert] = useAlert();
  const [tab, setTab] = useState('activity');

  const [actions, setActions] = useState([]);
  const [actors, setActors] = useState([]);
  const [filters, setFilters] = useState({ search: '', actor: '', action: '', from: '', to: '' });
  const [logs, setLogs] = useState(null); // { rows, total, pages, page }
  const [logsLoading, setLogsLoading] = useState(true);

  const [result, setResult] = useState('');
  const [attempts, setAttempts] = useState(null); // { rows, total, pages, page }
  const [attemptsLoading, setAttemptsLoading] = useState(false);

  const loadLogs = useCallback(
    async (page = 1) => {
      setLogsLoading(true);
      try {
        const params = new URLSearchParams({ page, limit: PAGE_LIMIT });
        for (const [key, value] of Object.entries(filters)) {
          if (value) params.set(key, value);
        }
        const data = await apiFetch(`/api/landlady/audit-log?${params}`);
        setLogs({
          rows: data.logs || [],
          total: data.total || data.pagination?.total || 0,
          pages: data.totalPages || data.pagination?.pages || 1,
          page,
        });
      } catch (err) {
        showAlert(err.message || 'Could not load the audit log.');
      } finally {
        setLogsLoading(false);
      }
    },
    [filters, showAlert]
  );

  const loadAttempts = useCallback(
    async (page = 1) => {
      setAttemptsLoading(true);
      try {
        const params = new URLSearchParams({ page, limit: PAGE_LIMIT });
        if (result) params.set('result', result);
        const data = await apiFetch(`/api/landlady/audit-log/access-attempts?${params}`);
        setAttempts({
          rows: data.attempts || [],
          total: data.total || 0,
          pages: data.totalPages || 1,
          page,
        });
      } catch (err) {
        showAlert(err.message || 'Could not load access attempts.');
      } finally {
        setAttemptsLoading(false);
      }
    },
    [result, showAlert]
  );

  useEffect(() => {
    apiFetch('/api/landlady/audit-log/actions')
      .then((data) => setActions(data.actions || []))
      .catch(() => {});
    apiFetch('/api/landlady/audit-log/actors')
      .then((data) => setActors(data.actors || []))
      .catch(() => {});
    loadLogs(1);
    // Initial load only; Apply/Reset re-run the queries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchTab = (next) => {
    setTab(next);
    if (next === 'access' && attempts === null) loadAttempts(1);
  };

  const resetFilters = () => {
    const cleared = { search: '', actor: '', action: '', from: '', to: '' };
    setFilters(cleared);
    // The state update is async, so query directly with the cleared values.
    setLogsLoading(true);
    const params = new URLSearchParams({ page: 1, limit: PAGE_LIMIT });
    apiFetch(`/api/landlady/audit-log?${params}`)
      .then((data) =>
        setLogs({
          rows: data.logs || [],
          total: data.total || data.pagination?.total || 0,
          pages: data.totalPages || data.pagination?.pages || 1,
          page: 1,
        })
      )
      .catch((err) => showAlert(err.message || 'Could not load the audit log.'))
      .finally(() => setLogsLoading(false));
  };

  return (
    <div className="admin-audit-log">
      <section className="card audit-panel">
        <div className="audit-head">
          <p className="audit-intro">Read-only, time-stamped record of tenant and landlady activity.</p>
          <div className="log-tabs" role="tablist" aria-label="Audit log views">
            <button
              className={`log-tab${tab === 'activity' ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={tab === 'activity'}
              onClick={() => switchTab('activity')}
            >
              Activity log
            </button>
            <button
              className={`log-tab${tab === 'access' ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={tab === 'access'}
              onClick={() => switchTab('access')}
            >
              Access attempts
            </button>
          </div>
        </div>

        {alert && <div className="audit-alert" role="alert">{alert.message}</div>}

        {tab === 'activity' && (
          <>
            <div className="audit-toolbar" role="search" aria-label="Filter audit log">
              <div className="toolbar-row">
                <div className="filter-group search-group">
                  <label htmlFor="input-search">Search</label>
                  <input
                    id="input-search"
                    type="search"
                    placeholder="Tenant or admin name, action, description…"
                    autoComplete="off"
                    value={filters.search}
                    onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                    onKeyDown={(e) => e.key === 'Enter' && loadLogs(1)}
                  />
                </div>
                <div className="toolbar-actions">
                  <button className="btn-apply" type="button" onClick={() => loadLogs(1)}>Apply</button>
                  <button className="btn-reset" type="button" onClick={resetFilters}>Reset</button>
                </div>
              </div>
              <div className="toolbar-row toolbar-fields">
                <div className="filter-group">
                  <label htmlFor="input-actor">Admin / Actor</label>
                  <select
                    id="input-actor"
                    value={filters.actor}
                    onChange={(e) => setFilters((prev) => ({ ...prev, actor: e.target.value }))}
                  >
                    <option value="">All admins</option>
                    {actors.map((actor) => (
                      <option key={actor.id} value={actor.id}>{actor.name}</option>
                    ))}
                  </select>
                </div>
                <div className="filter-group">
                  <label htmlFor="input-action">Action</label>
                  <select
                    id="input-action"
                    value={filters.action}
                    onChange={(e) => setFilters((prev) => ({ ...prev, action: e.target.value }))}
                  >
                    <option value="">All actions</option>
                    {actions.map((action) => (
                      <option key={action} value={action}>{action}</option>
                    ))}
                  </select>
                </div>
                <div className="filter-group">
                  <label htmlFor="input-from">From</label>
                  <input
                    id="input-from"
                    type="date"
                    value={filters.from}
                    onChange={(e) => setFilters((prev) => ({ ...prev, from: e.target.value }))}
                  />
                </div>
                <div className="filter-group">
                  <label htmlFor="input-to">To</label>
                  <input
                    id="input-to"
                    type="date"
                    value={filters.to}
                    onChange={(e) => setFilters((prev) => ({ ...prev, to: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            {logsLoading && <div className="state-box">Loading activity log…</div>}
            {!logsLoading && logs?.rows.length === 0 && (
              <div className="state-box">No log entries match your filters.</div>
            )}

            {!logsLoading && logs && logs.rows.length > 0 && (
              <>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Name</th>
                        <th>Role</th>
                        <th>Action</th>
                        <th>Description</th>
                        <th>IP Address</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.rows.map((log) => {
                        const role = log.actor?.role || (log.actor?.type === 'tenant' ? 'Tenant' : 'Admin');
                        return (
                          <tr key={log.id || log._id}>
                            <Timestamp iso={log.createdAt} />
                            <td><span>{log.actor?.name || 'Unknown'}</span></td>
                            <td>
                              <span className={`actor-type ${role.toLowerCase()}`}>{role}</span>
                            </td>
                            <td>
                              <span className={`action-chip ${actionChipClass(log.action)}`}>
                                {log.action || '—'}
                              </span>
                            </td>
                            <td className="description">{log.description || '—'}</td>
                            <td className="ip">{log.ipAddress || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="audit-foot">
                  <span className="audit-count">
                    {logs.total.toLocaleString()} log entr{logs.total === 1 ? 'y' : 'ies'}
                  </span>
                  <Pagination page={logs.page} pages={logs.pages} onChange={loadLogs} />
                </div>
              </>
            )}
          </>
        )}

        {tab === 'access' && (
          <>
            <div className="audit-toolbar" role="search" aria-label="Filter access attempts">
              <div className="toolbar-row">
                <div className="filter-group">
                  <label htmlFor="input-result">Result</label>
                  <select id="input-result" value={result} onChange={(e) => setResult(e.target.value)}>
                    <option value="">All attempts</option>
                    <option value="success">Successful</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
                <div className="toolbar-actions">
                  <button className="btn-apply" type="button" onClick={() => loadAttempts(1)}>Apply</button>
                </div>
              </div>
            </div>

            {attemptsLoading && <div className="state-box">Loading access attempts…</div>}
            {!attemptsLoading && attempts?.rows.length === 0 && (
              <div className="state-box">No access attempts match your filters.</div>
            )}

            {!attemptsLoading && attempts && attempts.rows.length > 0 && (
              <>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Who</th>
                        <th>Identifier used</th>
                        <th>Result</th>
                        <th>Reason</th>
                        <th>IP Address</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attempts.rows.map((attempt, index) => (
                        <tr key={attempt.id || attempt._id || index}>
                          <Timestamp iso={attempt.attemptedAt} />
                          <td>
                            <span>{attempt.actor?.name || 'Unknown'}</span>
                            <span className={`actor-type ${attempt.actorType}`}>
                              {attempt.actorType === 'landlady' ? 'admin' : 'tenant'}
                            </span>
                          </td>
                          <td className="target">{attempt.identifierUsed || '—'}</td>
                          <td>
                            <span className={`result-badge ${attempt.isSuccessful ? 'success' : 'failed'}`}>
                              {attempt.isSuccessful ? 'Successful' : 'Failed'}
                            </span>
                          </td>
                          <td className="description">{attempt.failureReason || '—'}</td>
                          <td className="ip">{attempt.ipAddress || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="audit-foot">
                  <span className="audit-count">
                    {attempts.total.toLocaleString()} access attempt{attempts.total === 1 ? '' : 's'}
                  </span>
                  <Pagination page={attempts.page} pages={attempts.pages} onChange={loadAttempts} />
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
