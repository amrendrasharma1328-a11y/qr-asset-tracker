import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Frame, StatusBadge, STATUS, fmtDate, fmtMoney } from '../components/ui.jsx';

export default function Assets() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = params.get('status') || '';
  const [assets, setAssets] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setAssets(null); setError('');
    const qs = new URLSearchParams({ ...(q && { q }), ...(status && { status }) }).toString();
    api(`/assets${qs ? `?${qs}` : ''}`).then((d) => setAssets(d.assets)).catch((e) => setError(e.message));
  }, [q, status]);

  const setFilter = (k, v) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n); };

  return (
    <>
      <div className="page-head">
        <div><h1>Assets</h1><p className="muted">{q ? <>Results for “{q}”</> : 'Assets you have access to'}</p></div>
        <select value={status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      <Frame className="table-frame">
        {error && <div className="error pad">{error}</div>}
        {!assets && !error && <p className="muted pad">Loading assets…</p>}
        {assets && assets.length === 0 && <p className="muted pad">No assets match.</p>}
        {assets && assets.length > 0 && (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Asset ID</th><th>Name</th><th>Category</th><th>Dept</th><th>Room</th><th>Status</th><th>Allotted to</th><th>Purchased</th><th className="num">Cost</th></tr></thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.id}>
                    <td className="mono">{a.asset_code}</td><td>{a.name}</td><td className="muted">{a.category}</td>
                    <td className="mono">{a.department_code}</td><td className="mono">{a.room}</td>
                    <td><StatusBadge status={a.status} /></td><td className="muted">{a.allotted_to || '—'}</td>
                    <td className="mono muted">{fmtDate(a.purchase_date)}</td><td className="num mono">{fmtMoney(a.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Frame>
    </>
  );
}
