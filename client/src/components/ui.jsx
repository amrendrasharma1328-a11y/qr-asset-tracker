export const STATUS = {
  in_use: { label: 'In Use', color: 'var(--green)' },
  in_store: { label: 'In Store', color: 'var(--blue)' },
  under_repair: { label: 'Under Repair', color: 'var(--amber)' },
  disposed: { label: 'Disposed', color: 'var(--red)' },
};

export function Frame({ children, className = '', as: Tag = 'section' }) {
  return (
    <Tag className={`frame ${className}`}>
      <i className="xh tl" /><i className="xh tr" /><i className="xh bl" /><i className="xh br" />
      {children}
    </Tag>
  );
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, color: 'var(--faint)' };
  return <span className="badge"><i style={{ background: s.color }} />{s.label}</span>;
}

export const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
export const fmtMoney = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
export function timeAgo(d) {
  const m = Math.floor((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24); return days < 30 ? `${days}d ago` : fmtDate(d);
}
export const ROLE_LABEL = { admin: 'Admin', department_head: 'Department Head', staff: 'Staff' };
