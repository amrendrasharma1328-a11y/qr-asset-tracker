import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Frame, ROLE_LABEL } from '../components/ui.jsx';

function DepartmentForm({ onClose, onSaved }) {
  const [form, setForm] = useState({ code: '', name: '' });
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setError('');
    try { await api('/management/departments', { method: 'POST', body: form }); onSaved(); } catch (e) { setError(e.message); }
  };
  return <div className="modal-backdrop"><Frame className="modal"><div className="modal-head"><h2>Add department</h2><button className="icon-btn" onClick={onClose}>×</button></div><form onSubmit={submit} className="form-grid">{error && <div className="error full">{error}</div>}<label className="full">Code<input required maxLength="10" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label><label className="full">Name<input required maxLength="120" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><div className="form-actions full"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">Create department</button></div></form></Frame></div>;
}

function UserForm({ departments, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'staff', department_id: '' });
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setError('');
    try {
      const body = { ...form, department_id: form.role === 'admin' ? null : Number(form.department_id) };
      if (!body.email) delete body.email;
      if (!body.password) delete body.password;
      const result = await api('/management/users', { method: 'POST', body });
      if (result.generated_password) {
        window.alert(`User created.\nEmail: ${result.user.email}\nTemporary password: ${result.generated_password}`);
      }
      onSaved();
    } catch (e) { setError(e.message); }
  };
  return <div className="modal-backdrop"><Frame className="modal"><div className="modal-head"><h2>Add user</h2><button className="icon-btn" onClick={onClose}>×</button></div><form onSubmit={submit} className="form-grid">{error && <div className="error full">{error}</div>}<label className="full">Full name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><label>Temporary password<input type="password" minLength="8" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label><label>Role<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{Object.keys(ROLE_LABEL).map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}</select></label>{form.role !== 'admin' && <label>Department<select required value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}><option value="">Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select></label>}<div className="form-actions full"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">Create user</button></div></form></Frame></div>;
}

export default function Management() {
  const { user } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [modal, setModal] = useState('');
  const load = () => {
    Promise.all([api('/management/departments'), api('/management/users')]).then(([d, u]) => { setDepartments(d.departments); setUsers(u.users); }).catch((e) => setError(e.message));
  };
  useEffect(load, []);
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const deactivate = async (u) => {
    if (!window.confirm(`${u.is_active ? 'Deactivate' : 'Reactivate'} ${u.name}?`)) return;
    try { await api(`/management/users/${u.id}`, { method: 'PATCH', body: { is_active: !u.is_active } }); load(); } catch (e) { setError(e.message); }
  };
  return <>
    <div className="page-head"><div><h1>Management</h1><p className="muted">Departments and account access.</p></div></div>
    {error && <div className="error">{error}</div>}
    <section className="management-section"><div className="section-head"><h2>Departments</h2><button className="btn" onClick={() => setModal('department')}>Add department</button></div><Frame className="table-frame"><div className="table-scroll"><table><thead><tr><th>Code</th><th>Name</th><th>Assets</th><th>Created</th></tr></thead><tbody>{departments.map((d) => <tr key={d.id}><td className="mono">{d.code}</td><td>{d.name}</td><td className="mono">{d.asset_count}</td><td className="mono">{new Date(d.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div></Frame></section>
    <section className="management-section"><div className="section-head"><h2>Users</h2><button className="btn" onClick={() => setModal('user')}>Add user</button></div><Frame className="table-frame"><div className="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr></thead><tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{ROLE_LABEL[u.role]}</td><td>{u.department_code || '—'}</td><td><span className={`badge ${u.is_active ? 'ok' : ''}`}>{u.is_active ? 'Active' : 'Disabled'}</span></td><td><button className="text-btn" onClick={() => deactivate(u)}>{u.is_active ? 'Deactivate' : 'Reactivate'}</button></td></tr>)}</tbody></table></div></Frame></section>
    {modal === 'department' && <DepartmentForm onClose={() => setModal('')} onSaved={() => { setModal(''); load(); }} />}
    {modal === 'user' && <UserForm departments={departments} onClose={() => setModal('')} onSaved={() => { setModal(''); load(); }} />}
  </>;
}
