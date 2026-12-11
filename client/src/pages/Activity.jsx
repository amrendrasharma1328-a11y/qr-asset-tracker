import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Frame, fmtDate } from '../components/ui.jsx';

const actions = ['', 'created', 'updated', 'allotted', 'transferred', 'status_changed'];

export default function Activity() {
  const [params, setParams] = useSearchParams();
  const action = params.get('action') || '';
  const page = Math.max(1, Number(params.get('page') || 1));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setData(null);
    api(`/activity?${new URLSearchParams({ ...(action && { action }), page, limit: 25 })}`).then(setData).catch((e) => setError(e.message));
  }, [action, page]);
  const set = (key, value) => { const next = new URLSearchParams(params); value ? next.set(key, value) : next.delete(key); next.delete('page'); setParams(next); };
  return <>
    <div className="page-head"><div><h1>Activity log</h1><p className="muted">Important asset events visible to your role.</p></div><select value={action} onChange={(e) => set('action', e.target.value)}><option value="">All activities</option>{actions.slice(1).map((a) => <option key={a} value={a}>{a.replaceAll('_', ' ')}</option>)}</select></div>
    <Frame className="table-frame">
      {error && <div className="error pad">{error}</div>}
      {!data && !error && <p className="muted pad">Loading activity…</p>}
      {data && data.activity.length === 0 && <p className="muted pad">No activity matches this filter.</p>}
      {data && data.activity.length > 0 && <><div className="table-scroll"><table><thead><tr><th>Timestamp</th><th>Activity</th><th>Asset</th><th>Department</th><th>Performed by</th></tr></thead><tbody>{data.activity.map((a) => <tr key={a.id}><td className="mono muted">{fmtDate(a.created_at)} · {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td><td><span className="badge">{a.action.replaceAll('_', ' ')}</span><div>{a.details}</div></td><td>{a.asset_id ? <Link className="code-link mono" to={`/assets/${a.asset_id}`}>{a.asset_code}</Link> : '—'}<div className="faint">{a.asset_name || ''}</div></td><td>{a.department_name || '—'}</td><td>{a.actor || 'System'}</td></tr>)}</tbody></table></div>
      <div className="pagination"><span className="muted">{data.pagination.total} events</span><div><button className="btn" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>Previous</button><button className="btn" disabled={page >= data.pagination.pages} onClick={() => set('page', String(page + 1))}>Next</button></div></div></>}
    </Frame>
  </>;
}
