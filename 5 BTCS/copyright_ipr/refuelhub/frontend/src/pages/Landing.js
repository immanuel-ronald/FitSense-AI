import React from 'react';

export default function Landing({ onOpenCustomer, onOpenCrew, onOpenAuth }) {
  return (
    <main className="landing-page">
      <nav className="landing-nav" aria-label="Primary navigation">
        <button className="landing-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <span className="landing-brand-mark"><span>R</span><small>H</small></span>
          <span>REFUEL HUB</span>
        </button>
        <div className="landing-nav-actions">
          <button className="landing-nav-link" onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })}>How it works</button>
          <button className="landing-nav-link" onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}>Features</button>
          <button className="landing-nav-link" onClick={onOpenCrew}>Crew console</button>
          <button className="landing-primary-button" onClick={onOpenCustomer}>Find your refuel</button>
        </div>
      </nav>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow"><span /> Mobile sports nutrition, delivered to the route</p>
          <h1>Fuel where<br /><em>the run happens.</em></h1>
          <p className="landing-lead">Pre-order recovery shakes, healthy meals and hydration at Bengaluru's active fitness hubs. We bring the refuel stop to the community.</p>
          <div className="landing-hero-actions">
            <button className="landing-primary-button landing-primary-large" onClick={onOpenCustomer}>Browse the menu</button>
            <button className="landing-secondary-button landing-primary-large" onClick={onOpenCrew}>Explore the crew platform</button>
          </div>
          <div className="landing-proof">
            <div><strong>5</strong><span>active city hubs</span></div>
            <div><strong>12</strong><span>nutrition options</span></div>
            <div><strong>&lt;4°C</strong><span>cold-chain target</span></div>
          </div>
        </div>
        <div className="landing-hero-visual" aria-label="Refuel Hub mobile service illustration">
          <div className="landing-route-card">
            <div className="landing-route-top"><span>LIVE ROUTE</span><strong><i /> Cubbon Park</strong></div>
            <div className="landing-truck">
              <div className="landing-truck-cabin">RH</div>
              <div className="landing-truck-body"><span>REFUEL</span><b>HUB</b></div>
            </div>
            <div className="landing-route-footer"><span>Serving now</span><b>06:30 AM</b></div>
          </div>
        </div>
      </section>

      <section className="landing-how" id="how-it-works">
        <div className="landing-section-heading">
          <p>HOW IT WORKS</p>
          <h2>A refuel stop without the detour.</h2>
          <span>Three simple steps. Zero extra kilometres.</span>
        </div>
        <div className="landing-step-grid">
          <article><span className="landing-step-number">01</span><div className="landing-step-icon">P</div><h3>Choose your stop</h3><p>Find the live Refuel Hub truck at parks, tracks and run-club meeting points.</p></article>
          <article><span className="landing-step-number">02</span><div className="landing-step-icon">O</div><h3>Pre-order your fuel</h3><p>Select recovery drinks, shakes and nutritious meals from the live menu.</p></article>
          <article><span className="landing-step-number">03</span><div className="landing-step-icon">GO</div><h3>Pick up and move</h3><p>Arrive at the scheduled stop, collect your order and get back to the route.</p></article>
        </div>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <p>BUILT FOR ACTIVE COMMUNITIES</p>
          <h2>More than a menu. A connected refuel network.</h2>
        </div>
        <div className="landing-feature-grid">
          <article><strong>Live route visibility</strong><p>See the active stop and vehicle status before leaving for pickup.</p></article>
          <article><strong>Nutrition details</strong><p>Compare calories and protein across every item in the live menu.</p></article>
          <article><strong>Pre-orders and tracking</strong><p>Schedule ahead and keep every customer pickup order in one place.</p></article>
          <article><strong>Community operations</strong><p>Give crews, runners and partners the tools to coordinate at the stop.</p></article>
        </div>
      </section>

      <section className="landing-benefits">
        <div className="landing-benefit-card landing-benefit-customer">
          <p>CUSTOMER EXPERIENCE</p>
          <h2>Ready when your workout is.</h2>
          <ul><li>Live pickup location</li><li>Nutrition and protein details</li><li>Pre-orders and streak rewards</li></ul>
          <button className="landing-secondary-button" onClick={onOpenCustomer}>Open customer portal</button>
        </div>
        <div className="landing-benefit-card landing-benefit-crew">
          <p>FOR THE CREW</p>
          <h2>One route. Every moving part.</h2>
          <ul><li>Live stops and order management</li><li>Member and partner operations</li><li>Cold-chain and route visibility</li></ul>
          <button className="landing-secondary-button" onClick={onOpenCrew}>Open crew console</button>
        </div>
      </section>

      <footer className="landing-footer">
        <button className="landing-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><span className="landing-brand-mark">RH</span><span>REFUEL HUB</span></button>
        <p>Fueling Athletes, One Stop at a Time.</p>
        <div><button onClick={onOpenCustomer}>Customer app</button><button onClick={onOpenCrew}>Crew dashboard</button><button onClick={onOpenAuth}>Sign in</button></div>
      </footer>
    </main>
  );
}
