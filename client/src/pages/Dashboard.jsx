import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Frame, StatusBadge, STATUS, fmtMoney, timeAgo } from '../components/ui.jsx';

const Stat = ({ label, value, color, to }) => (
  <Link to={to} className="stat-link">
    <Frame className="stat">
      <div className="stat-label"><i style={{ background: color || 'var(--faint)' }} />{label}</div>
      <div className="stat-value mono">{value}</div>
    </Frame>
  </Link>
);

function Bars({ rows, labelKey, valueKey, max, title }) {
  return (
    <Frame className="panel">
      <h2>{title}</h2>
      <div className="bars">
        {rows.map((r) => (
          <div key={r[labelKey]} className="bar-row">
            <span className="bar-label">{r[labelKey]}</span>
            <span className="bar-track"><i style={{ width: `${max ? (r[valueKey] / max) * 100 : 0}%` }} /></span>
            <span className="mono bar-val">{r[valueKey]}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function Activity({ items }) {
  return (
    <Frame className="panel">
      <h2>Recent activity</h2>
      {items.length === 0 && <p className="muted">Nothing yet.</p>}
      <ul className="feed">
        {items.map((a) => (
          <li key={a.id}>
            <div>{a.details}</div>
            <div className="faint"><span className="mono">{a.asset_code || '—'}</span>{a.asset_name ? ` · ${a.asset_name}` : ''} · {a.actor || 'System'} · {timeAgo(a.created_at)}</div>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function Transfers({ items }) {
  return (
    <Frame className="panel">
      <h2>Recent transfers</h2>
      {items.length === 0 && <p className="muted">No transfers.</p>}
      <ul className="feed">
        {items.map((t) => (
          <li key={t.id}>
            <div><span className="mono">{t.asset_code}</span> {t.asset_name}</div>
            <div className="faint"><span className="mono">{t.from_department}/{t.from_room} → {t.to_department}/{t.to_room}</span> · {timeAgo(t.created_at)}</div>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/dashboard').then(setD).catch((e) => setError(e.message)); }, []);

  if (error) return <div className="error">{error}</div>;
  if (!d) return <p className="muted">Loading dashboard…</p>;
  const s = d.stats;
  const title = { admin: 'Institution overview', department_head: `${user.department_name}`, staff: 'My assets' }[user.role];
  const sub = { admin: 'All departments', department_head: 'Department overview', staff: 'Assets currently allotted to you' }[user.role];

  return (
    <>
      <div className="page-head"><div><h1>{title}</h1><p className="muted">{sub}</p></div>
        {user.role !== 'staff' && <div className="muted mono">Book value {fmtMoney(s.book_value)}</div>}</div>

      {user.role === 'staff' ? (
        <>
          <div className="stats two"><Stat label="Allotted to me" value={s.total} to="/assets" /><Stat label="Under repair" value={s.under_repair} color={STATUS.under_repair.color} to="/assets?status=under_repair" /></div>
          <Frame className="table-frame">
            {d.myAssets.length === 0 ? <p className="muted pad">No assets are allotted to you.</p> : (
              <div className="table-scroll"><table>
                <thead><tr><th>Asset ID</th><th>Name</th><th>Category</th><th>Room</th><th>Status</th></tr></thead>
                <tbody>{d.myAssets.map((a) => (
                  <tr key={a.id}><td className="mono">{a.asset_code}</td><td>{a.name}</td><td className="muted">{a.category}</td><td className="mono">{a.room}</td><td><StatusBadge status={a.status} /></td></tr>
                ))}</tbody></table></div>
            )}
          </Frame>
          <div className="grid one"><Activity items={d.activity} /></div>
        </>
      ) : (
        <>
          <div className="stats">
            <Stat label="Total assets" value={s.total} to="/assets" />
            <Stat label="In use" value={s.in_use} color={STATUS.in_use.color} to="/assets?status=in_use" />
            <Stat label="In store" value={s.in_store} color={STATUS.in_store.color} to="/assets?status=in_store" />
            <Stat label="Under repair" value={s.under_repair} color={STATUS.under_repair.color} to="/assets?status=under_repair" />
            <Stat label="Disposed" value={s.disposed} color={STATUS.disposed.color} to="/assets?status=disposed" />
          </div>
          <div className="grid">
            {d.byDepartment && <Bars title="Assets by department" rows={d.byDepartment} labelKey="code" valueKey="total" max={Math.max(...d.byDepartment.map((x) => x.total))} />}
            {d.byCategory && <Bars title="Assets by category" rows={d.byCategory} labelKey="category" valueKey="total" max={Math.max(...d.byCategory.map((x) => x.total))} />}
            <Transfers items={d.transfers} />
            <Activity items={d.activity} />
          </div>
        </>
      )}
    </>
  );
}
