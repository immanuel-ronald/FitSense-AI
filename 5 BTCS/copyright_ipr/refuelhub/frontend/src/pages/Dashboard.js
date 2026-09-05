import React, { useState, useEffect } from 'react';

const API = 'http://localhost:5000/api';

export default function Dashboard({ onNavigate }) {
  const [stats, setStats] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [menu, setMenu] = useState([]);

  useEffect(() => {
    fetch(`${API}/stats`).then(r => r.json()).then(setStats).catch(() => {});
    fetch(`${API}/orders`).then(r => r.json()).then(d => setRecentOrders(d.slice(0, 5))).catch(() => {});
    fetch(`${API}/menu`).then(r => r.json()).then(setMenu).catch(() => {});
  }, []);

  const cards = stats ? [
    { icon: '📋', value: stats.todayOrders, label: "Today's Orders", action: () => onNavigate('orders') },
    { icon: '💰', value: `₹${stats.todayRevenue}`, label: "Today's Revenue", action: () => onNavigate('analytics') },
    { icon: '🏃', value: stats.activeMembers, label: 'Active Members', action: () => onNavigate('members', { filter: 'active' }) },
    { icon: '🤝', value: stats.totalPartners, label: 'Partners & Clubs', action: () => onNavigate('partners') },
  ] : [];

  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">REFUEL<span>HUB</span> DASHBOARD</h1>
          <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-primary"
            onClick={() => onNavigate('orders', { openOrderModal: true })}
            title="Click to create a new order"
          >
            ➕ New Order
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => onNavigate('location')}
            title="Click to check live food truck GPS map"
          >
            📍 Live GPS Map
          </button>
        </div>
      </div>

      {/* Weather & Live GPS Mini Banner */}
      <div
        className="interactive-card"
        onClick={() => onNavigate('location')}
        style={{
          background: 'linear-gradient(135deg, var(--surface) 0%, rgba(255,92,0,0.12) 100%)',
          border: '1px solid rgba(255,92,0,0.4)',
          borderRadius: 'var(--radius)',
          padding: '16px 20px',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          transition: 'all 0.2s'
        }}
        title="Click to view full Live GPS Tracking & Route Schedule"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ fontSize: '2rem' }}>🚚</span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--orange)' }}>
              LIVE AT: {stats?.activeLocation || 'Cubbon Park Main Gate'}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
              {stats?.weatherCondition || '☀️ Clear Sky – Ideal Running Weather'} | Fridge: {stats?.fridgeTemperature || '3.8°C (Optimal)'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="badge badge-green">LIVE GPS GPS ACTIVE</span>
          <span style={{ color: 'var(--orange)', fontSize: '1.2rem' }}>➔</span>
        </div>
      </div>

      {/* Clickable Stat Cards */}
      <div className="stats-grid">
        {cards.map((c, i) => (
          <div
            className="stat-card interactive-card"
            key={i}
            onClick={c.action}
            title={`Click to open ${c.label}`}
            style={{ cursor: 'pointer' }}
          >
            <div className="stat-icon">{c.icon}</div>
            <div className="stat-value">{c.value ?? '–'}</div>
            <div className="stat-label">{c.label}</div>
            <div className="stat-card-hint">Click to view ➔</div>
          </div>
        ))}
      </div>

      {/* Orders Table & Quick Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
        {/* Today's Orders */}
        <div className="section-card">
          <div className="section-card-header">
            <div className="section-card-title">TODAY'S RECENT ORDERS</div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('orders')}>View All ➔</button>
          </div>
          {recentOrders.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📋</div>
              <div className="empty-text">No orders yet today</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr><th>Customer</th><th>Total</th><th>Status</th><th>Type</th></tr>
              </thead>
              <tbody>
                {recentOrders.map(o => (
                  <tr key={o.id} onClick={() => onNavigate('orders')} style={{ cursor: 'pointer' }}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{o.customerName}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{o.pickupTime || o.time}</div>
                    </td>
                    <td style={{ fontFamily: 'Space Mono, monospace' }}>₹{o.total}</td>
                    <td>
                      <span className={`badge ${o.status === 'completed' ? 'badge-green' : 'badge-yellow'}`}>
                        {o.status}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${o.type === 'preorder' ? 'badge-orange' : 'badge-blue'}`}>
                        {o.type === 'preorder' ? '⏰ Pre-Order' : '⚡ Instant'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Quick Actions (100% Clickable) */}
        <div className="section-card">
          <div className="section-card-header">
            <div className="section-card-title">QUICK ACTIONS & SHORTCUTS</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { icon: '📋', text: 'View today\'s orders & calendar', color: 'var(--orange)', action: () => onNavigate('orders') },
              { icon: '🏃', text: 'Add a new member or subscriber', color: 'var(--green)', action: () => onNavigate('members', { openMemberModal: true }) },
              { icon: '🤝', text: 'Contact a business partner or run club', color: '#0091ff', action: () => onNavigate('partners') },
              { icon: '➕', text: 'Create a new pre-order / instant order', color: 'var(--yellow)', action: () => onNavigate('orders', { openOrderModal: true }) },
              { icon: '📊', text: 'Check financial unit economics & spoilage', color: 'var(--green)', action: () => onNavigate('analytics') },
            ].map((a, i) => (
              <div
                key={i}
                onClick={a.action}
                className="interactive-card"
                style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '12px 16px', borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface2)', border: '1px solid var(--border)',
                  cursor: 'pointer', transition: 'all 0.18s'
                }}
                title={`Click to trigger: ${a.text}`}
              >
                <span style={{ fontSize: '1.3rem' }}>{a.icon}</span>
                <span style={{ fontSize: '0.85rem', color: 'var(--text)', flex: 1 }}>{a.text}</span>
                <span style={{ color: a.color, fontSize: '0.9rem' }}>➔</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Menu & Nutrition Highlights */}
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">POPULAR NUTRITION ITEMS & MACRO TRANSPARENCY</div>
          <span className="badge badge-green">NUTRITION-CONSCIOUS</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {menu.slice(0, 4).map(item => (
            <div
              key={item.id}
              onClick={() => onNavigate('orders', { openOrderModal: true })}
              className="interactive-card"
              style={{
                padding: '16px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--surface2)',
                border: '1px solid var(--border)',
                cursor: 'pointer'
              }}
              title="Click to add to pre-order"
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '1.6rem' }}>{item.icon}</span>
                <span className="badge badge-yellow">★ {item.rating}</span>
              </div>
              <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '4px' }}>{item.name}</div>
              <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.2rem', color: 'var(--green)' }}>₹{item.price}</div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <span className="badge badge-orange">{item.protein} Protein</span>
                <span className="badge badge-blue">{item.calories} kcal</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Banner */}
      <div
        className="section-card interactive-card"
        onClick={() => onNavigate('location')}
        style={{
          marginTop: '20px',
          background: 'linear-gradient(135deg, var(--surface) 0%, rgba(255,92,0,0.08) 100%)',
          borderColor: 'rgba(255,92,0,0.3)',
          cursor: 'pointer'
        }}
        title="Click to view live location map"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span style={{ fontSize: '2.5rem' }}>🚚</span>
          <div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.4rem', color: 'var(--orange)', letterSpacing: '2px' }}>
              ON ROUTE REFUEL HUB
            </div>
            <div style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>
              "Fueling Athletes, One Stop at a Time" — Bengaluru's premier mobile sports nutrition truck
            </div>
          </div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
            <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>Price Range</div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.5rem', color: 'var(--green)' }}>₹29 – ₹299</div>
          </div>
        </div>
      </div>
    </div>
  );
}
