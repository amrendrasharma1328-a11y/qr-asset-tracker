import { useEffect, useState } from 'react';
import { api, apiBlob } from '../api.js';
import { Frame, StatusBadge, STATUS, fmtMoney } from '../components/ui.jsx';

function Distribution({ title, rows, labelKey, valueKey }) {
  const max = Math.max(1, ...rows.map((row) => Number(row[valueKey])));
  return <Frame className="panel"><h2>{title}</h2><div className="bars">{rows.map((row) => (
    <div className="bar-row" key={row[labelKey]}><span className="bar-label">{row[labelKey]}</span><span className="bar-track"><i style={{ width: `${(row[valueKey] / max) * 100}%` }} /></span><span className="mono bar-val">{row[valueKey]}</span></div>
  ))}</div></Frame>;
}

export default function Reports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/reports/summary').then(setData).catch((e) => setError(e.message));
  }, []);
  const download = async () => {
    setBusy(true); setError('');
    try { await apiBlob('/reports/export.csv', 'asset-report.csv'); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (error && !data) return <div className="error">{error}</div>;
  if (!data) return <p className="muted">Loading reports…</p>;
  return <>
    <div className="page-head"><div><h1>Reports & analytics</h1><p className="muted">Metrics are limited to assets available to your role.</p></div><button className="btn" onClick={download} disabled={busy}>{busy ? 'Exporting…' : 'Export CSV'}</button></div>
    {error && <div className="error">{error}</div>}
    <div className="report-totals">
      <Frame className="stat"><div className="stat-label">Total assets</div><div className="stat-value mono">{data.totals.total}</div></Frame>
      <Frame className="stat"><div className="stat-label">Total asset cost</div><div className="stat-value mono compact">{fmtMoney(data.totals.total_cost)}</div></Frame>
      <Frame className="stat"><div className="stat-label">Active book value</div><div className="stat-value mono compact">{fmtMoney(data.totals.active_cost)}</div></Frame>
    </div>
    <div className="grid">
      <Distribution title="Department-wise asset counts" rows={data.departments} labelKey="code" valueKey="total" />
      <Distribution title="Status-wise asset counts" rows={data.statuses.map((x) => ({ ...x, label: STATUS[x.status]?.label || x.status }))} labelKey="label" valueKey="total" />
      <Distribution title="Category distribution" rows={data.categories} labelKey="category" valueKey="total" />
      <Frame className="panel"><h2>Asset cost by category</h2><div className="cost-list">{data.categories.map((row) => <div key={row.category}><span>{row.category}</span><span className="mono">{fmtMoney(row.total_cost)}</span></div>)}</div></Frame>
    </div>
    <Frame className="table-frame repairs"><h2>Assets under repair</h2>
      {data.repairs.length === 0 ? <p className="muted pad">No assets are currently under repair.</p> : <div className="table-scroll"><table><thead><tr><th>Asset ID</th><th>Name</th><th>Category</th><th>Department</th><th>Room</th><th>Status</th><th className="num">Cost</th></tr></thead><tbody>{data.repairs.map((a) => <tr key={a.id}><td className="mono">{a.asset_code}</td><td>{a.name}</td><td>{a.category}</td><td>{a.department_name}</td><td className="mono">{a.room}</td><td><StatusBadge status="under_repair" /></td><td className="num mono">{fmtMoney(a.cost)}</td></tr>)}</tbody></table></div>}
    </Frame>
  </>;
}
