import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Link className="brand" to="/" aria-label="AssetTrace home">
          <span className="logo"><i /><i /><i /><i /></span>
          <span>AssetTrace</span>
        </Link>
        <nav aria-label="Primary">
          <a href="#assets">Assets</a>
          <a href="#qr">QR tracking</a>
          <a href="#reports">Reports</a>
          <a href="#access">Role access</a>
        </nav>
        <Link className="btn" to="/login">Sign in</Link>
      </header>

      <main>
        <section className="landing-hero" id="platform">
          <div className="hero-copy">
            <span className="eyebrow">AssetTrace operations</span>
            <h1>Know every asset.<br /><span>Control every move!</span></h1>
            <p>A live, auditable asset register for every department. Track ownership, location, repairs, transfers and QR records from one friendly workspace.</p>
            <div className="hero-actions">
              <Link className="btn primary" to="/login">Open workspace</Link>
              <a className="btn" href="#reports">Explore platform</a>
            </div>
          </div>

          <aside className="frame hero-card" aria-label="Live asset summary">
            <div className="hero-card-head"><strong>Live asset register</strong><span className="muted">Today</span></div>
            <div className="hero-metric"><span>Assets tracked</span><strong>1,248</strong></div>
            <div className="hero-metric"><span>Currently in use</span><strong>836</strong></div>
            <div className="hero-metric"><span>Under repair</span><strong>24</strong></div>
            <p className="hero-note">Every move leaves a clear, auditable note.</p>
          </aside>
        </section>

        <section className="landing-section" id="reports">
          <div className="section-intro">
            <span className="eyebrow">One source of truth</span>
            <h2>Built for accountable asset operations.</h2>
            <p>From registration to final transfer, every record stays connected to the person, department, location and action responsible for it.</p>
          </div>
          <div className="feature-grid">
            <article className="frame feature-card" id="assets"><span className="feature-number">01</span><h3>Asset lifecycle</h3><p>Create, edit, search, filter and retire assets with complete history.</p></article>
            <article className="frame feature-card" id="qr"><span className="feature-number">02</span><h3>QR operations</h3><p>Generate labels, print sheets and open public records from any phone.</p></article>
            <article className="frame feature-card"><span className="feature-number">03</span><h3>Reports</h3><p>Review department, status, category and cost analytics with scoped CSV exports.</p></article>
          </div>
          <div className="role-grid" id="access">
            <div><strong>Administrator</strong><span>Institution-wide assets, users, departments and reports.</span></div>
            <div><strong>Department Head</strong><span>Local assets, authorized staff and department transfers.</span></div>
            <div><strong>Staff</strong><span>Only assets currently allotted to that account.</span></div>
          </div>
          <div className="frame landing-cta"><div><h2>Ready to take control of your assets?</h2><p>Sign in with your institution account to continue.</p></div><Link className="btn primary" to="/login">Sign in to AssetTrace</Link></div>
          <footer className="landing-footer"><span>AssetTrace</span><span>QR-Based Asset Tracking System</span></footer>
        </section>
      </main>
    </div>
  );
}
