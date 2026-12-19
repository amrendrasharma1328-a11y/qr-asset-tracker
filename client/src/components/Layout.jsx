import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { ROLE_LABEL, timeAgo } from './ui.jsx';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z' },
  { to: '/assets', label: 'Assets', icon: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8' },
  { to: '/reports', label: 'Reports', icon: 'M4 19V9M10 19V5M16 19v-7M22 19V3M2 21h20' },
  { to: '/activity', label: 'Activity', icon: 'M3 12a9 9 0 101.8-5.4M3 3v6h6M12 7v5l3 2' },
];

const Icon = ({ d }) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

function useOutside(ref, onOut) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && onOut();
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [ref, onOut]);
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  useEffect(() => { api('/dashboard/notifications').then((d) => setItems(d.notifications)).catch(() => { }); }, []);
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="icon-btn" aria-label="Notifications" onClick={() => setOpen(!open)}>
        <Icon d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
        {items.length > 0 && <b className="dot" />}
      </button>
      {open && (
        <div className="pop right wide">
          <div className="pop-title">Notifications</div>
          {items.length === 0 && <p className="muted pad">No recent activity.</p>}
          {items.map((n) => (
            <div key={n.id} className="note">
              <div>{n.details}</div>
              <div className="faint"><span className="mono">{n.asset_code || '—'}</span> · {timeAgo(n.created_at)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  const initials = user.name.replace(/^(Dr|Mr|Mrs)\.?\s/, '').split(' ').map((w) => w[0]).slice(0, 2).join('');
  return (
    <div className="pop-wrap" ref={ref}>
      <button className="avatar" aria-label="Profile menu" onClick={() => setOpen(!open)}>{initials}</button>
      {open && (
        <div className="pop right">
          <div className="pad"><div>{user.name}</div><div className="faint">{user.email}</div>
            <div className="faint">{ROLE_LABEL[user.role]}{user.department_code ? ` · ${user.department_code}` : ''}</div></div>
          <button className="menu-item" onClick={logout}>Sign out</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => setDrawer(false), [loc.pathname]);

  const submit = (e) => { e.preventDefault(); nav(`/assets${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); };

  return (
    <div className="shell">
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}
      <aside className={`sidebar ${drawer ? 'open' : ''}`}>
        <div className="brand"><span className="logo"><i /><i /><i /><i /></span>AssetTrace</div>
        <nav>
          {NAV.filter((n) => n.to !== '/management' || user.role === 'admin').map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/dashboard'} className="nav-item"><Icon d={n.icon} />{n.label}</NavLink>
          ))}
          {user.role !== 'staff' && (
            <NavLink to="/requests" className="nav-item">
              <Icon d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM19 8v6M22 11h-6" />
              Requests
            </NavLink>
          )}
          {user.role === 'admin' && <NavLink to="/management" className="nav-item"><Icon d="M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.6v.2h-4V21a1.7 1.7 0 00-1-1.6 1.7 1.7 0 00-1.9.3l-.1.1-2.8-2.8.1-.1a1.7 1.7 0 00.3-1.9A1.7 1.7 0 003 14H3v-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 001.9.3A1.7 1.7 0 0011 3V3h4v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1L20.8 7l-.1.1a1.7 1.7 0 00-.3 1.9 1.7 1.7 0 001.6 1h.2v4H22a1.7 1.7 0 00-2.6 1z" />Management</NavLink>}
        </nav>
        <div className="side-foot">
          <div className="faint">Signed in as</div>
          <div>{ROLE_LABEL[user.role]}</div>
          <div className="faint">{user.department_name || 'All departments'}</div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open navigation" onClick={() => setDrawer(true)}><Icon d="M3 6h18M3 12h18M3 18h18" /></button>
          <form className="search" onSubmit={submit} role="search">
            <Icon d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search assets by code, name, category or room" aria-label="Search assets" />
          </form>
          <Notifications />
          <ProfileMenu />
        </header>
        <main className="content"><Outlet /></main>
      </div>
      <nav className="bottom-nav" aria-label="Primary">
        {NAV.slice(0, 3).map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/dashboard'} className="bn-item"><Icon d={n.icon} />{n.label}</NavLink>)}
      </nav>
    </div>
  );
}
