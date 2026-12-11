import { Link } from 'react-router-dom';
import { Frame } from '../components/ui.jsx';

const features = [
  ['Asset lifecycle', 'Register, search, update and safely retire assets with complete audit trails.'],
  ['QR operations', 'Generate durable QR labels, print sheets and open public asset records from any phone.'],
  ['Controlled access', 'Admin, department head and staff roles receive only the data they are authorized to use.'],
];

export default function Landing() {
  return <main className="landing">
    <header className="landing-nav">
      <Link className="brand" to="/"><span className="logo"><i /><i /><i /><i /></span>AssetTrace</Link>
      <Link className="btn" to="/login">Sign in</Link>
    </header>
    <section className="landing-hero">
      <div className="hero-copy">
        <div className="eyebrow">QR-based institutional asset tracking</div>
        <h1>Know where every asset is.<br /><span>And who is responsible.</span></h1>
        <p>AssetTrace gives institutions a secure, auditable system for managing physical assets, allotments, transfers and QR-based verification.</p>
        <div className="hero-actions"><Link className="btn primary" to="/login">Access your workspace</Link><a className="btn" href="#features">Explore features</a></div>
      </div>
      <Frame className="hero-frame">
        <div className="hero-frame-head"><span>LIVE ASSET REGISTER</span><span className="mono">SYSTEM ONLINE</span></div>
        <div className="hero-metric"><span>Traceability</span><strong>End-to-end</strong></div>
        <div className="hero-metric"><span>QR access</span><strong>Mobile ready</strong></div>
        <div className="hero-metric"><span>Permission model</span><strong>Role enforced</strong></div>
        <div className="hero-scan"><span className="scan-mark">⌗</span><div><strong>Scan. Identify. Verify.</strong><small>Public record with authenticated full details.</small></div></div>
      </Frame>
    </section>
    <section className="landing-section" id="features">
      <div className="section-intro"><div className="eyebrow">One system, complete control</div><h2>Built for accountable asset operations.</h2><p>From registration to transfer history, every action is recorded and every view follows backend authorization rules.</p></div>
      <div className="feature-grid">{features.map(([title, copy], index) => <Frame className="feature-card" key={title}><span className="feature-number mono">0{index + 1}</span><h3>{title}</h3><p>{copy}</p></Frame>)}</div>
    </section>
    <section className="landing-section roles-section">
      <div className="section-intro"><div className="eyebrow">Designed around responsibility</div><h2>Clear access for every role.</h2></div>
      <div className="role-grid">
        <div><strong>Administrator</strong><span>Institution-wide assets, users, departments and reports.</span></div>
        <div><strong>Department Head</strong><span>Department assets, authorized staff and local transfers.</span></div>
        <div><strong>Staff</strong><span>Only assets currently allotted to that person.</span></div>
      </div>
    </section>
    <section className="landing-cta"><div><h2>Ready to manage assets with confidence?</h2><p>Sign in with your institution account to continue.</p></div><Link className="btn primary" to="/login">Sign in to AssetTrace</Link></section>
    <footer className="landing-footer"><span>AssetTrace</span><span className="muted">QR-Based Asset Tracking System</span></footer>
  </main>;
}
