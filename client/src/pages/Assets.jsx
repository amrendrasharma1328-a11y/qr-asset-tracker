import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, apiBlob } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Frame, StatusBadge, STATUS, fmtDate, fmtMoney } from '../components/ui.jsx';

const blank = {
  name: '', category: '', purchase_date: new Date().toISOString().slice(0, 10),
  cost: '', department_id: '', room: '', status: 'in_store',
};

export function AssetForm({ asset, departments, onClose, onSaved }) {
  const { user } = useAuth();
  const [form, setForm] = useState(asset ? {
    name: asset.name,
    category: asset.category,
    purchase_date: asset.purchase_date?.slice(0, 10),
    cost: asset.cost,
    department_id: asset.department_id,
    room: asset.room,
    status: asset.status,
  } : { ...blank, department_id: user.role === 'department_head' ? user.department_id : '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = { ...form, cost: Number(form.cost), department_id: Number(form.department_id) };
      if (asset) {
        delete body.department_id;
        await api(`/assets/${asset.id}`, { method: 'PATCH', body });
      } else {
        await api('/assets', { method: 'POST', body });
      }
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <Frame className="modal" as="section" role="dialog" aria-modal="true" aria-labelledby="asset-form-title">
        <div className="modal-head"><div><h2 id="asset-form-title">{asset ? 'Edit asset' : 'Add new asset'}</h2><p className="muted">Asset code is generated automatically.</p></div><button className="icon-btn" onClick={onClose} aria-label="Close">×</button></div>
        <form onSubmit={submit} className="form-grid">
          {error && <div className="error full">{error}</div>}
          <label className="full">Asset name<input required minLength="2" maxLength="160" value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label>Category<input required minLength="2" maxLength="60" value={form.category} onChange={(e) => set('category', e.target.value)} /></label>
          <label>Purchase date<input required type="date" max={new Date().toISOString().slice(0, 10)} value={form.purchase_date} onChange={(e) => set('purchase_date', e.target.value)} /></label>
          <label>Cost (₹)<input required type="number" min="0" step="0.01" value={form.cost} onChange={(e) => set('cost', e.target.value)} /></label>
          <label>Department<select required disabled={asset || user.role === 'department_head'} value={form.department_id} onChange={(e) => set('department_id', e.target.value)}>
            <option value="">Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
          </select></label>
          <label>Room / location<input required maxLength="40" value={form.room} onChange={(e) => set('room', e.target.value)} /></label>
          <label>Status<select value={form.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <div className="form-actions full"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={saving}>{saving ? 'Saving…' : asset ? 'Save changes' : 'Create asset'}</button></div>
        </form>
      </Frame>
    </div>
  );
}

export default function Assets() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = params.get('status') || '';
  const category = params.get('category') || '';
  const department = params.get('department') || '';
  const page = Math.max(1, Number(params.get('page') || 1));
  const [data, setData] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [selected, setSelected] = useState([]);
  const [downloading, setDownloading] = useState(false);

  const load = () => {
    setData(null); setError('');
    const qs = new URLSearchParams({ ...(q && { q }), ...(status && { status }), ...(category && { category }), ...(department && { department_id: department }), page, limit: 20 });
    api(`/assets?${qs}`).then(setData).catch((e) => setError(e.message));
  };
  const loadCategories = () => {
    api('/assets/categories').then((d) => setCategories(d.categories)).catch((e) => setError(e.message));
  };
  useEffect(load, [q, status, category, department, page]);
  useEffect(() => {
    api('/management/departments').then((d) => setDepartments(d.departments)).catch(() => {});
    loadCategories();
  }, []);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    next.delete('page');
    setParams(next);
  };
  const toggle = (id) => setSelected((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  const downloadSheet = async () => {
    setDownloading(true);
    try { await apiBlob(`/assets/qr-sheet?ids=${selected.join(',')}`, 'asset-qr-labels.html'); }
    catch (e) { setError(e.message); }
    finally { setDownloading(false); }
  };
  const updatePage = (next) => { const n = new URLSearchParams(params); n.set('page', next); setParams(n); };

  return (
    <>
      <div className="page-head">
        <div><h1>Assets</h1><p className="muted">{q ? `Results for “${q}”` : 'Manage and track institutional assets'}</p></div>
        <div className="actions">
          {selected.length > 0 && <button className="btn" disabled={downloading} onClick={downloadSheet}>{downloading ? 'Preparing…' : `Print ${selected.length} QR label${selected.length === 1 ? '' : 's'}`}</button>}
          {user.role !== 'staff' && <button className="btn primary" onClick={() => setForm({})}>Add asset</button>}
        </div>
      </div>
      <Frame className="filter-frame">
        <div className="filters">
          <label>Search<input value={q} onChange={(e) => setFilter('q', e.target.value)} placeholder="Code, name, category or room" /></label>
          <label>Status<select value={status} onChange={(e) => setFilter('status', e.target.value)}><option value="">All statuses</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label>Category<select value={category} onChange={(e) => setFilter('category', e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          {user.role === 'admin' && <label>Department<select value={department} onChange={(e) => setFilter('department', e.target.value)}><option value="">All departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}</select></label>}
        </div>
      </Frame>
      <Frame className="table-frame">
        {error && <div className="error pad">{error}</div>}
        {!data && !error && <p className="muted pad">Loading assets…</p>}
        {data && data.assets.length === 0 && <p className="muted pad">No assets match the selected filters.</p>}
        {data && data.assets.length > 0 && (
          <>
            <div className="table-scroll"><table>
              <thead><tr><th><input type="checkbox" aria-label="Select all" checked={data.assets.every((a) => selected.includes(a.id))} onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...data.assets.map((a) => a.id)])] : selected.filter((id) => !data.assets.some((a) => a.id === id)))} /></th><th>Asset ID</th><th>Name</th><th>Category</th><th>Dept</th><th>Room</th><th>Status</th><th>Allotted to</th><th>Purchased</th><th className="num">Cost</th><th>Actions</th></tr></thead>
              <tbody>{data.assets.map((a) => <tr key={a.id}><td><input type="checkbox" checked={selected.includes(a.id)} onChange={() => toggle(a.id)} aria-label={`Select ${a.asset_code}`} /></td><td><Link className="code-link mono" to={`/assets/${a.id}`}>{a.asset_code}</Link></td><td><Link to={`/assets/${a.id}`}>{a.name}</Link></td><td className="muted">{a.category}</td><td className="mono">{a.department_code}</td><td className="mono">{a.room}</td><td><StatusBadge status={a.status} /></td><td className="muted">{a.allotted_to || '—'}</td><td className="mono muted">{fmtDate(a.purchase_date)}</td><td className="num mono">{fmtMoney(a.cost)}</td><td>{user.role !== 'staff' && <button className="text-btn" onClick={() => setForm(a)}>Edit</button>}</td></tr>)}</tbody>
            </table></div>
            <div className="pagination"><span className="muted">{data.pagination.total} assets · page {data.pagination.page} of {Math.max(1, data.pagination.pages)}</span><div><button className="btn" disabled={page <= 1} onClick={() => updatePage(page - 1)}>Previous</button><button className="btn" disabled={page >= data.pagination.pages} onClick={() => updatePage(page + 1)}>Next</button></div></div>
          </>
        )}
      </Frame>
      {form && <AssetForm asset={form.id ? form : null} departments={departments} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); loadCategories(); }} />}
    </>
  );
}
