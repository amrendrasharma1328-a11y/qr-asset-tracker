import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Frame, timeAgo } from '../components/ui.jsx';

export default function Requests() {
    const { user } = useAuth();
    const [items, setItems] = useState(null);
    const [error, setError] = useState('');
    const [approved, setApproved] = useState(null); // { name, email }
    const [busyId, setBusyId] = useState(null);

    const load = () => {
        api('/signup/requests')
            .then((d) => setItems(d.requests))
            .catch((e) => setError(e.message));
    };
    useEffect(load, []);

    if (user.role === 'staff') return <Navigate to="/dashboard" replace />;

    const approve = async (r) => {
        setBusyId(r.id); setError('');
        try {
            const d = await api(`/signup/requests/${r.id}/approve`, { method: 'POST' });
            setApproved({ name: r.name, email: d.login_email });
            load();
        } catch (e) { setError(e.message); }
        finally { setBusyId(null); }
    };

    const reject = async (r) => {
        if (!window.confirm(`Reject the request from ${r.name}?`)) return;
        setBusyId(r.id); setError('');
        try {
            await api(`/signup/requests/${r.id}/reject`, { method: 'POST' });
            load();
        } catch (e) { setError(e.message); }
        finally { setBusyId(null); }
    };

    return (
        <>
            <div className="page-head">
                <div>
                    <h1>Access requests</h1>
                    <p className="muted">
                        {user.role === 'admin' ? 'Staff waiting for approval in any department.' : 'Staff waiting for approval in your department.'}
                    </p>
                </div>
            </div>

            {approved && (
                <div className="public-note" role="status">
                    <strong>{approved.name}</strong> is approved. Tell them to sign in with{' '}
                    <span className="mono">{approved.email}</span> and the password they chose.{' '}
                    <button className="text-btn" onClick={() => setApproved(null)}>Dismiss</button>
                </div>
            )}
            {error && <div className="error">{error}</div>}

            <Frame className="table-frame">
                {!items && !error && <p className="muted pad">Loading requests…</p>}
                {items && items.length === 0 && <p className="muted pad">No pending requests. New staff requests will appear here.</p>}
                {items && items.length > 0 && (
                    <div className="table-scroll">
                        <table>
                            <thead><tr><th>Name</th><th>Department</th><th>Requested</th><th>Action</th></tr></thead>
                            <tbody>
                                {items.map((r) => (
                                    <tr key={r.id}>
                                        <td>{r.name}</td>
                                        <td><span className="mono">{r.department_code}</span> <span className="muted">{r.department_name}</span></td>
                                        <td className="muted">{timeAgo(r.created_at)}</td>
                                        <td>
                                            <button className="btn primary" disabled={busyId === r.id} onClick={() => approve(r)}>Approve</button>{' '}
                                            <button className="text-btn" disabled={busyId === r.id} onClick={() => reject(r)}>Reject</button>
                                        </td>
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