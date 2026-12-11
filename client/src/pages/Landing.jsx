import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { mountLidar } from '../lib/lidar.js';

const agents = [
  { id: 1, kind: 'Projector', distance: '38 ft', speed: 'In use' },
  { id: 2, kind: 'Lab scope', distance: '32 ft', speed: 'Repair' },
  { id: 3, kind: 'Printer', distance: '44 ft', speed: 'In store' },
  { id: 4, kind: 'Total station', distance: '27 ft', speed: 'In use' },
];

export default function Landing() {
  const rootRef = useRef(null);
  useEffect(() => {
    const cleanup = mountLidar(rootRef.current);
    return cleanup;
  }, []);

  const selectAgent = (id) => {
    const root = rootRef.current;
    root?.querySelectorAll('[data-agent]').forEach((button) => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.agent) === id));
    });
    root?.__lidarSelect?.(id);
  };

  return (
    <section ref={rootRef} className="ld" data-ld="sightline">
      <canvas className="ld-canvas" aria-hidden="true" />
      <div className="ld-fallback" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="ld-labels" aria-hidden="true" />

      <header className="ld-bar">
        <a className="ld-brand" href="#" aria-label="AssetTrace home">
          <span className="ld-sensor" aria-hidden="true"><i /><i /><i /></span>
          <span>ASSETTRACE</span>
        </a>
        <nav aria-label="Primary">
          <a href="#assets">Assets</a>
          <a href="#qr">QR tracking</a>
          <a href="#reports">Reports</a>
          <a href="#access">Role access</a>
        </nav>
        <details className="ld-mobile-menu">
          <summary>Menu</summary>
          <nav aria-label="Mobile primary">
            <a href="#assets">Assets</a>
            <a href="#qr">QR tracking</a>
            <a href="#reports">Reports</a>
            <a href="#access">Role access</a>
          </nav>
        </details>
        <Link className="ld-sales" to="/login">Sign in</Link>
      </header>

      <main className="ld-grid">
        <div className="ld-copy" id="platform">
          <div className="ld-kicker"><span />AssetTrace operations</div>
          <h1>Know every asset. Control every move.</h1>
          <p>A live, auditable asset register for every department. Track ownership, location, repairs, transfers and QR records from one secure workspace.</p>
          <p className="ld-drag">Drag the live scene to explore asset locations.</p>
          <div className="ld-actions">
            <Link className="ld-primary" to="/login">Open workspace</Link>
            <a className="ld-secondary" href="#reports">Explore platform</a>
          </div>
        </div>

        <aside className="ld-tracker" id="tracking" aria-labelledby="tracker-title">
          <div className="ld-tracker-head"><h2 id="tracker-title">Live assets</h2><span>4 records</span></div>
          <div className="ld-agent-list">
            {agents.map((agent) => (
              <button key={agent.id} type="button" data-agent={agent.id} aria-pressed={agent.id === 1} onClick={() => selectAgent(agent.id)}>
                <span className="ld-agent-mark" aria-hidden="true" />
                <span className="ld-agent-kind">{agent.kind}</span>
                <span className="ld-agent-measure"><b data-distance={agent.id}>{agent.distance}</b><small data-speed={agent.id} data-status="true">{agent.speed}</small></span>
              </button>
            ))}
          </div>
          <div className="ld-tracker-foot"><span>Live register</span><i />Secure sync</div>
        </aside>
      </main>

      <div className="ld-rail" aria-hidden="true"><span>QR enabled</span><span>Role controlled</span><span>Audit ready</span></div>

      <section className="ld-details" id="reports">
        <div className="ld-section-copy">
          <div className="ld-kicker"><span />One source of truth</div>
          <h2>Built for accountable asset operations.</h2>
          <p>From registration to final transfer, every record stays connected to the person, department, location and action responsible for it.</p>
        </div>
        <div className="ld-feature-grid">
          <article id="assets"><span>01</span><h3>Asset lifecycle</h3><p>Create, edit, search, filter and retire assets with complete history.</p></article>
          <article id="qr"><span>02</span><h3>QR operations</h3><p>Generate labels, print sheets and open public records from any phone.</p></article>
          <article><span>03</span><h3>Reports</h3><p>Review department, status, category and cost analytics with scoped CSV exports.</p></article>
        </div>
        <div className="ld-role-grid" id="access">
          <div><strong>Administrator</strong><span>Institution-wide assets, users, departments and reports.</span></div>
          <div><strong>Department Head</strong><span>Local assets, authorized staff and department transfers.</span></div>
          <div><strong>Staff</strong><span>Only assets currently allotted to that account.</span></div>
        </div>
        <div className="ld-cta"><div><h2>Ready to take control of your assets?</h2><p>Sign in with your institution account to continue.</p></div><Link className="ld-primary" to="/login">Sign in to AssetTrace</Link></div>
        <footer><span>AssetTrace</span><span>QR-Based Asset Tracking System</span></footer>
      </section>
    </section>
  );
}
