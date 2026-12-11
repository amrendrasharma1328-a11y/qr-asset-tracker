import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Frame } from '../components/ui.jsx';

export default function Signup() {
    const [departments, setDepartments] = useState([]);
    const [form, setForm] = useState({ name: '', department_id: '', password: '', confirm: '' });
    const [error, setError] = useState('');
    const [done, setDone] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        api('/signup/departments')
            .then((d) => setDepartments(d.departments))
            .catch((e) => setError(e.message));
    }, []);

    const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));

    const submit = async (e) => {
        e.preventDefault();
        setError('');
        if (form.password.length < 8) return setError('Password must be at least 8 characters');
        if (form.password !== form.confirm) return setError('Passwords do not match');
        setBusy(true);
        try {
            await api('/signup/request', {
                method: 'POST',
                body: { name: form.name, department_id: Number(form.department_id), password: form.password },
            });
            setDone(true);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    if (done) {
        return (
            <div className="login-wrap">
                <Frame className="login-card">
                    <div className="brand"><span className="logo"><i /><i /><i /><i /></span>AssetTrace</div>
                    <h1>Request sent</h1>
                    <p className="muted">
                        Your department head will review it. Once approved, they will give you your login email
                        (it looks like <span className="mono">name.dept@college.edu</span>). Sign in with that email
                        and the password you just chose.
                    </p>
                    <Link className="btn primary" to="/login">Back to sign in</Link>
                </Frame>
            </div>
        );
    }

    return (
        <div className="login-wrap">
            <Frame className="login-card">
                <div className="brand"><span className="logo"><i /><i /><i /><i /></span>AssetTrace</div>
                <h1>Request access</h1>
                <p className="muted">For staff. Your department head approves new accounts.</p>
                <form onSubmit={submit} noValidate>
                    <label>Full name
                        <input required minLength="2" maxLength="120" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus />
                    </label>
                    <label>Department
                        <select required value={form.department_id} onChange={(e) => set('department_id', e.target.value)}>
                            <option value="">Select department</option>
                            {departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}
                        </select>
                    </label>
                    <label>Password
                        <input type="password" autoComplete="new-password" minLength="8" value={form.password} onChange={(e) => set('password', e.target.value)} />
                    </label>
                    <label>Confirm password
                        <input type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
                    </label>
                    {error && <div className="error" role="alert">{error}</div>}
                    <button className="btn primary" disabled={busy || !form.name.trim() || !form.department_id}>
                        {busy ? 'Sending…' : 'Send request'}
                    </button>
                </form>
                <p className="faint dev-hint">Already approved? <Link to="/login">Sign in</Link></p>
            </Frame>
        </div>
    );
}