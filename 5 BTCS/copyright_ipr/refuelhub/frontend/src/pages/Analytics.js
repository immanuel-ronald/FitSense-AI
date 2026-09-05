import React, { useState, useEffect } from 'react';

const API = 'http://localhost:5000/api';

export default function Analytics({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Dynamic calculator state
  const [truckCost, setTruckCost] = useState(800000);
  const [monthlyOrders, setMonthlyOrders] = useState(350);
  const [avgTicket, setAvgTicket] = useState(180);
  const [marginPercent, setMarginPercent] = useState(42);

  useEffect(() => {
    fetch(`${API}/analytics`)
      .then(r => r.json())
      .then(d => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: '40px', color: 'var(--text-dim)' }}>Loading Unit Economics & Intelligence Data...</div>;

  const ue = data?.unitEconomics || {};
  const stops = data?.conversionByStop || [];
  const spoilage = data?.spoilageLogs || [];

  // Calculation calculations
  const calcRevenue = monthlyOrders * avgTicket;
  const calcGrossProfit = Math.round(calcRevenue * (marginPercent / 100));
  const fixedOpEx = 38000; // Driver salary + fuel + fridge battery/generator + maintenance
  const netMonthlyProfit = calcGrossProfit - fixedOpEx;
  const monthsToPayback = netMonthlyProfit > 0 ? (truckCost / netMonthlyProfit).toFixed(1) : '∞';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">UNIT ECONOMICS <span>& ROUTE INTELLIGENCE</span></h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            Financial Stress Testing, Perishable Spoilage Audit & Footfall Conversion
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => onNavigate && onNavigate('orders')} title="Go to Orders calendar">
          📋 View Order Records
        </button>
      </div>

      {/* Unit Economics Highlight Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">💰</div>
          <div className="stat-value">₹{ue.initialInvestment?.toLocaleString('en-IN')}</div>
          <div className="stat-label">Initial Capex (1 Truck)</div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🎯</div>
          <div className="stat-value">{ue.breakEvenTransactionsPerMonth} orders</div>
          <div className="stat-label">Monthly Break-Even Volume</div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">📊</div>
          <div className="stat-value">{ue.grossMargin}</div>
          <div className="stat-label">Avg Gross Margin (Post-Spoilage)</div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">❄️</div>
          <div className="stat-value" style={{ color: 'var(--green)' }}>{ue.coldChainCompliance}</div>
          <div className="stat-label">Cold Chain Compliance</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
        <div className="section-card analytics-chart-card">
          <div className="section-card-header"><div className="section-card-title">Conversion by stop</div><span className="badge badge-green">Live route mix</span></div>
          <div className="bar-chart" aria-label="Conversion by stop chart">
            {stops.map(stop => <div className="bar-chart-item" key={stop.stop}><span>{stop.stop.split(' ')[0]}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.min(parseFloat(stop.conversion) * 3.5, 100)}%` }} /></div><b>{stop.conversion}</b></div>)}
          </div>
        </div>
        <div className="section-card analytics-chart-card">
          <div className="section-card-header"><div className="section-card-title">Revenue trend</div><span className="badge badge-yellow">Monthly run rate</span></div>
          <div className="revenue-chart" aria-label="Revenue trend chart"><div className="revenue-line" /><div className="revenue-labels"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></div>
        </div>
        {/* Footfall & Conversion by Athletic Hub */}
        <div className="section-card">
          <div className="section-card-header">
            <div className="section-card-title">REAL FOOTFALL & CONVERSION BY STOP</div>
            <span className="badge badge-orange">COMMUNITY MOAT</span>
          </div>

          <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginBottom: '16px' }}>
            Measured morning run club footfalls vs RefuelHub order conversions:
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>Athletic Hub / Stop</th>
                <th>Footfall</th>
                <th>Orders</th>
                <th>Conversion</th>
                <th>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {stops.map((s, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 600 }}>📍 {s.stop}</td>
                  <td style={{ fontFamily: 'Space Mono, monospace' }}>{s.footfall}</td>
                  <td style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.1rem', color: 'var(--orange)' }}>{s.orders}</td>
                  <td><span className="badge badge-green">{s.conversion}</span></td>
                  <td style={{ fontFamily: 'Space Mono, monospace', color: 'var(--green)' }}>₹{s.revenue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Dynamic Financial Stress-Tester */}
        <div className="section-card" style={{ background: 'linear-gradient(135deg, var(--surface) 0%, rgba(255,92,0,0.05) 100%)' }}>
          <div className="section-card-header">
            <div className="section-card-title">INTERACTIVE UNIT ECONOMICS CALCULATOR</div>
            <span className="badge badge-yellow">STRESS-TEST MOAT</span>
          </div>

          <div className="form-grid" style={{ gap: '10px' }}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Monthly Orders: {monthlyOrders}</label>
                <input
                  type="range" min="100" max="1000" step="10"
                  value={monthlyOrders}
                  onChange={e => setMonthlyOrders(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Avg Order Value (AOV): ₹{avgTicket}</label>
                <input
                  type="range" min="50" max="400" step="10"
                  value={avgTicket}
                  onChange={e => setAvgTicket(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Margin % (accounting produce spoilage): {marginPercent}%</label>
              <input
                type="range" min="20" max="70" step="1"
                value={marginPercent}
                onChange={e => setMarginPercent(Number(e.target.value))}
              />
            </div>

            <div style={{
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: '16px',
              marginTop: '8px',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px'
            }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'Space Mono, monospace' }}>EST. MONTHLY REVENUE</div>
                <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.6rem', color: 'var(--orange)' }}>₹{calcRevenue.toLocaleString('en-IN')}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'Space Mono, monospace' }}>NET PROFIT / MO</div>
                <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.6rem', color: netMonthlyProfit > 0 ? 'var(--green)' : 'var(--red)' }}>
                  ₹{netMonthlyProfit.toLocaleString('en-IN')}
                </div>
              </div>
              <div style={{ gridColumn: 'span 2', paddingTop: '8px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Est. Capex Payback Horizon:</span>
                <span style={{ fontFamily: 'Space Mono, monospace', fontWeight: 'bold', color: 'var(--yellow)' }}>{monthsToPayback} months</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Perishable Spoilage Audit Log */}
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">PERISHABLE PRODUCE SPOILAGE LOG</div>
          <span className="badge badge-red">COLD CHAIN AUDIT</span>
        </div>

        {spoilage.length === 0 ? (
          <div className="empty-state">No spoilage logs recorded.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th>Perishable Item</th><th>Qty Lost</th><th>Direct Cost</th><th>Root Cause Audit</th></tr>
            </thead>
            <tbody>
              {spoilage.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.78rem' }}>{l.date}</td>
                  <td style={{ fontWeight: 600 }}>{l.item}</td>
                  <td>{l.quantity}</td>
                  <td style={{ fontFamily: 'Space Mono, monospace', color: 'var(--red)' }}>₹{l.cost}</td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
