import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, apiBlob } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Frame, StatusBadge, fmtDate, fmtMoney, timeAgo } from '../components/ui.jsx';
import { AssetForm } from './Assets.jsx';

function Modal({ title, children, onClose }) {
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <Frame className="modal" role="dialog" aria-modal="true"><div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose}>×</button></div>{children}</Frame>
  </div>;
}

function AllotForm({ asset, onClose, onSaved }) {
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLoadingUsers(true);
    api(`/management/users?department_id=${asset.department_id}&role=staff`)
      .then((d) => setUsers(d.users))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingUsers(false));
  }, [asset.department_id]);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { await api(`/assets/${asset.id}/allot`, { method: 'POST', body: { user_id: Number(userId), reason } }); onSaved(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return <Modal title="Allot asset" onClose={onClose}><form onSubmit={submit} className="form-grid">
    {error && <div className="error full">{error}</div>}
    <label className="full">Staff member<select required disabled={loadingUsers || users.length === 0} value={userId} onChange={(e) => setUserId(e.target.value)}>
      <option value="">{loadingUsers ? 'Loading staff…' : users.length ? 'Select staff' : 'No active staff in this department'}</option>
      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </select>{!loadingUsers && users.length === 0 && <small className="faint">Add an active staff account in Management for this department.</small>}</label>
    <label className="full">Reason / notes<textarea value={reason} maxLength="500" onChange={(e) => setReason(e.target.value)} /></label>
    <div className="form-actions full"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || loadingUsers || users.length === 0}>{busy ? 'Allotting…' : 'Allot asset'}</button></div>
  </form></Modal>;
}

function TransferForm({ asset, departments, onClose, onSaved }) {
  const [departmentId, setDepartmentId] = useState(String(asset.department_id));
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState('');
  const [room, setRoom] = useState(asset.room);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLoadingUsers(true);
    setError('');
    setUsers([]);
    api(`/management/users?department_id=${departmentId}&role=staff`)
      .then((d) => setUsers(d.users))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingUsers(false));
  }, [departmentId]);
  const submit = async (e) => {
    e.preventEvent?.();
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/assets/${asset.id}/transfer`, { method: 'POST', body: { to_department_id: Number(departmentId), to_user_id: userId ? Number(userId) : null, to_room: room, reason } });
      onSaved();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return <Modal title="Transfer asset" onClose={onClose}><form onSubmit={submit} className="form-grid">
    {error && <div className="error full">{error}</div>}
    <label>Target department<select required value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setUserId(''); }}>{departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select></label>
    <label>New holder<select disabled={loadingUsers} value={userId} onChange={(e) => setUserId(e.target.value)}>
      <option value="">{loadingUsers ? 'Loading staff…' : users.length ? 'Unassigned / department asset' : 'No active staff in this department'}</option>
      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </select>{!loadingUsers && users.length === 0 && <small className="faint">You can still transfer the asset without assigning a staff member.</small>}</label>
    <label className="full">New room / location<input required maxLength="40" value={room} onChange={(e) => setRoom(e.target.value)} /></label>
    <label className="full">Reason (required)<textarea required minLength="3" maxLength="500" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
    <div className="form-actions full"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Transferring…' : 'Transfer asset'}</button></div>
  </form></Modal>;
}

export default function AssetDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');
  const [modal, setModal] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => {
    setError('');
    api(`/assets/${id}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, [id]);
  useEffect(() => {
    api('/management/departments').then((d) => setDepartments(d.departments)).catch(() => {});
  }, []);
  const remove = async () => {
    if (!window.confirm('Delete this asset? This is only allowed when no history exists.')) return;
    setBusy(true);
    try { await api(`/assets/${id}`, { method: 'DELETE' }); nav('/assets'); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const download = async () => {
    setBusy(true);
    try { await apiBlob(`/assets/${id}/qr-label.svg`, `${data.asset.asset_code}-label.svg`); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (error && !data) return <div className="error">{error}</div>;
  if (!data) return <p className="muted">Loading asset…</p>;
  const a = data.asset;
  const canManage = user.role !== 'staff';
  return <>
    <div className="page-head"><div><Link className="back-link" to="/assets">← Assets</Link><h1>{a.name}</h1><p className="mono muted">{a.asset_code}</p></div>
      <div className="actions">{canManage && <button className="btn" onClick={() => setModal('edit')}>Edit</button>}<button className="btn" onClick={download} disabled={busy}>Download QR label</button>{canManage && <button className="btn danger" onClick={remove} disabled={busy}>Delete</button>}</div>
    </div>
    <div className="detail-grid">
      <Frame className="panel detail-main"><h2>Asset information</h2><dl className="detail-list">
        <div><dt>Status</dt><dd><StatusBadge status={a.status} /></dd></div><div><dt>Department</dt><dd>{a.department_name} <span className="mono muted">({a.department_code})</span></dd></div>
        <div><dt>Category</dt><dd>{a.category}</dd></div><div><dt>Room / location</dt><dd className="mono">{a.room}</dd></div>
        <div><dt>Purchase date</dt><dd>{fmtDate(a.purchase_date)}</dd></div><div><dt>Purchase cost</dt><dd className="mono">{fmtMoney(a.cost)}</dd></div>
        <div><dt>Current holder</dt><dd>{a.allotted_to || 'Unassigned'}</dd></div><div><dt>Last updated</dt><dd>{timeAgo(a.updated_at)}</dd></div>
      </dl></Frame>
      <Frame className="panel"><h2>Allotment & transfer</h2>
        {a.allotted_to ? <p><span className="muted">Currently allotted to</span><br /><strong>{a.allotted_to}</strong><br /><span className="faint">Since {fmtDate(a.allotted_at)}</span></p> : <p className="muted">This asset is currently unassigned.</p>}
        {canManage && <div className="stack-actions">{!a.allotted_to && <button className="btn primary" onClick={() => setModal('allot')}>Allot to staff</button>}<button className="btn" onClick={() => setModal('transfer')}>Transfer asset</button></div>}
      </Frame>
    </div>
    <Frame className="table-frame history-frame"><h2>Permanent transfer history</h2>
      {data.history.length === 0 ? <p className="muted pad">No allotment or transfer history.</p> : <div className="table-scroll"><table><thead><tr><th>Action</th><th>From</th><th>To</th><th>Performed by</th><th>Reason</th><th>Date</th></tr></thead><tbody>{data.history.map((h) => (
        <tr key={h.id}><td><span className="badge">{h.action}</span></td><td>{h.from_department || '—'}{h.from_holder ? ` / ${h.from_holder}` : ''}</td><td>{h.to_department || '—'}{h.to_holder ? ` / ${h.to_holder}` : ''}</td><td>{h.performed_by || '—'}</td><td>{h.reason || '—'}</td><td className="mono">{fmtDate(h.created_at)}</td></tr>
      ))}</tbody></table></div>}
    </Frame>
    {modal === 'edit' && <AssetForm asset={a} departments={departments} onClose={() => setModal('')} onSaved={() => { setModal(''); load(); }} />}
    {modal === 'allot' && <AllotForm asset={a} onClose={() => setModal('')} onSaved={() => { setModal(''); load(); }} />}
    {modal === 'transfer' && <TransferForm asset={a} departments={departments} onClose={() => setModal('')} onSaved={() => { setModal(''); load(); }} />}
  </>;
}
