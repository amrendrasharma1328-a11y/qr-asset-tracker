import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Frame, StatusBadge } from '../components/ui.jsx';

export default function QRPage() {
  const { identifier } = useParams();
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/public/assets/${identifier}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [identifier]);

  if (error) {
    return (
      <main className="public-page">
        <Frame className="public-card">
          <h1>QR code not found</h1>
          <p className="muted">{error}</p>
          <Link className="btn" to="/">
            Return to application
          </Link>
        </Frame>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="public-page">
        <p className="muted">Loading asset…</p>
      </main>
    );
  }

  const a = data.asset;

  return (
    <main className="public-page">
      <Frame className="public-card">
        <div className="brand">
          <span className="logo">
            <i />
            <i />
            <i />
            <i />
          </span>
          AssetTrace
        </div>

        <div className="public-kicker">Public asset record</div>
        <h1>{a.name}</h1>
        <p className="mono muted">{a.asset_code}</p>

        <dl className="detail-list">
          <div>
            <dt>Category</dt>
            <dd>{a.category}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{a.department_name}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={a.status} />
            </dd>
          </div>
        </dl>

        <div className="public-note">
          Full asset details, location and holder information require authentication.
        </div>

        <Link
          className="btn primary"
          to={user ? `/assets/${a.id}` : '/login'}
        >
          {user ? 'Open asset details' : 'Sign in for full details'}
        </Link>
      </Frame>
    </main>
  );
}
