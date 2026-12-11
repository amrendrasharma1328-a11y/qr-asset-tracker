import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Frame } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (!email.trim() || !password) return setError('Enter your email and password');
    setBusy(true);
    try { await login(email.trim(), password); nav(loc.state?.from || '/', { replace: true }); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <Frame className="login-card">
        <div className="brand"><span className="logo"><i /><i /><i /><i /></span>AssetTrace</div>
        <h1>Sign in</h1>
        <p className="muted">College asset management console</p>
        <form onSubmit={submit} noValidate>
          <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@college.edu" autoFocus /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="faint dev-hint">Staff and new here? <Link to="/signup">Request access</Link></p>
      </Frame>
    </div>
  );
}
