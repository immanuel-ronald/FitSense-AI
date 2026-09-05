import React, { useState, useEffect } from 'react';

const API = 'http://localhost:5000/api';

export default function Members({ autoOpenModal, resetModalFlag, initialFilter }) {
  const [members, setMembers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState(initialFilter || 'all');
  const [form, setForm] = useState({ name: '', phone: '', email: '', plan: 'monthly', preferredStop: 'Cubbon Park Main Gate' });

  const fetchMembers = () => {
    fetch(`${API}/members`).then(r => r.json()).then(setMembers).catch(() => {});
  };

  useEffect(() => { fetchMembers(); }, []);

  useEffect(() => {
    if (initialFilter) setPlanFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    if (autoOpenModal) {
      setShowModal(true);
      if (resetModalFlag) resetModalFlag();
    }
  }, [autoOpenModal, resetModalFlag]);

  const filtered = members.filter(m => {
    const matchesSearch = m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.phone || '').includes(search) ||
      (m.email || '').toLowerCase().includes(search.toLowerCase());
    
    if (planFilter === 'all') return matchesSearch;
    if (planFilter === 'active') return matchesSearch && m.status === 'active';
    if (planFilter === 'monthly') return matchesSearch && m.plan === 'monthly';
    if (planFilter === 'weekly') return matchesSearch && m.plan === 'weekly';
    return matchesSearch;
  });

  const submit = async () => {
    if (!form.name || !form.phone) return alert('Name and phone are required.');
    await fetch(`${API}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    });
    setShowModal(false);
    setForm({ name: '', phone: '', email: '', plan: 'monthly', preferredStop: 'Cubbon Park Main Gate' });
    fetchMembers();
  };

  const incrementStreak = async (id) => {
    await fetch(`${API}/members/${id}/streak`, { method: 'POST' });
    fetchMembers();
  };

  const toggleStatus = async (id, current) => {
    await fetch(`${API}/members/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: current === 'active' ? 'inactive' : 'active' })
    });
    fetchMembers();
  };

  const deleteMember = async (id) => {
    if (!window.confirm('Remove this member?')) return;
    await fetch(`${API}/members/${id}`, { method: 'DELETE' });
    fetchMembers();
  };

  const planBadge = (plan) => {
    if (plan === 'monthly') return <span className="badge badge-orange">Monthly Plan</span>;
    if (plan === 'weekly') return <span className="badge badge-blue">Weekly Plan</span>;
    return <span className="badge badge-yellow">Event Pass</span>;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">MEMBERS <span>& HABIT STREAKS</span></h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            5th Shake Free Loyalty Streaks, Subscriptions & Referral Moat
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)} title="Click to add a subscriber">
          + Add Subscriber / Runner
        </button>
      </div>

      {/* 100% Clickable Stat Cards for Filtering */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
        {[
          { id: 'all', icon: '🏃', value: members.length, label: 'All Registered Runners' },
          { id: 'active', icon: '🟢', value: members.filter(m => m.status === 'active').length, label: 'Active Subscribers' },
          { id: 'monthly', icon: '📅', value: members.filter(m => m.plan === 'monthly').length, label: 'Monthly Plan Members' },
          { id: 'weekly', icon: '🗓️', value: members.filter(m => m.plan === 'weekly').length, label: 'Weekly Plan Members' },
        ].map((c) => (
          <div
            className="stat-card interactive-card"
            key={c.id}
            onClick={() => setPlanFilter(c.id)}
            style={{
              cursor: 'pointer',
              border: planFilter === c.id ? '2px solid var(--orange)' : '1px solid var(--border)',
              background: planFilter === c.id ? 'var(--orange-glow)' : 'var(--surface)'
            }}
            title={`Click to filter by ${c.label}`}
          >
            <div className="stat-icon">{c.icon}</div>
            <div className="stat-value">{c.value}</div>
            <div className="stat-label">{c.label}</div>
          </div>
        ))}
      </div>

      {/* Members Table */}
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">SUBSCRIBER DIRECTORY</div>
          <input
            placeholder="Search by name, phone, referral code..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: '260px' }}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🏃</div>
            <div className="empty-text">No members found matching filter</div>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Athlete / Member</th>
                <th>Habit Streak & Loyalty</th>
                <th>Subscription & Next Bill</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(m => (
                <tr key={m.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>📍 Stop: {m.preferredStop || 'Cubbon Park'}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--orange)', fontFamily: 'Space Mono, monospace' }}>
                      Ref: {m.referralCode || 'REFUEL'} ({m.totalReferrals || 0} invites)
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="badge badge-orange" style={{ fontSize: '0.8rem' }}>
                        🔥 {m.streakCount || 1} Run Streak
                      </span>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => incrementStreak(m.id)}
                        title="Increment streak when athlete attends morning run"
                      >
                        +1 Run
                      </button>
                    </div>
                    {(m.freeRewardsAvailable || 0) > 0 && (
                      <div style={{ marginTop: '4px' }}>
                        <span className="badge badge-green">🎁 FREE SHAKE READY!</span>
                      </div>
                    )}
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '2px', fontFamily: 'Space Mono, monospace' }}>
                      Points: {m.loyaltyPoints || 50} pts
                    </div>
                  </td>
                  <td>
                    <div>{planBadge(m.plan)}</div>
                    <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Next Bill: {m.nextBillingDate || '2026-09-15'}
                    </div>
                  </td>
                  <td>
                    <div className="contact-actions">
                      <a className="contact-btn contact-call" href={`tel:${m.phone}`} title="Call member">📞</a>
                      {m.phone && (
                        <a className="contact-btn contact-wa" href={`https://wa.me/91${m.phone}`} target="_blank" rel="noreferrer" title="WhatsApp member">💬</a>
                      )}
                      {m.email && (
                        <a className="contact-btn contact-email" href={`mailto:${m.email}`} title="Email member">✉️</a>
                      )}
                    </div>
                    <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '4px' }}>{m.phone}</div>
                  </td>
                  <td>
                    <span
                      className={`badge ${m.status === 'active' ? 'badge-green' : 'badge-red'}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => toggleStatus(m.id, m.status)}
                      title="Click to toggle active status"
                    >
                      {m.status}
                    </span>
                  </td>
                  <td>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteMember(m.id)} title="Remove subscriber">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add Member Modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <div className="modal-title">ADD SUBSCRIBER / ATHLETE</div>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Athlete's full name" />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Phone *</label>
                  <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="9876543210" />
                </div>
                <div className="form-group">
                  <label className="form-label">Subscription Plan</label>
                  <select value={form.plan} onChange={e => setForm(f => ({ ...f, plan: e.target.value }))}>
                    <option value="weekly">Weekly Plan (₹399/wk)</option>
                    <option value="monthly">Monthly Plan (₹1,499/mo)</option>
                    <option value="event">Event Pass</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Preferred Truck Stop Location</label>
                <select value={form.preferredStop} onChange={e => setForm(f => ({ ...f, preferredStop: e.target.value }))}>
                  <option value="Cubbon Park Main Gate">Cubbon Park Main Gate</option>
                  <option value="Kanteerava Stadium Track">Kanteerava Stadium Track</option>
                  <option value="Indiranagar 100ft Road">Indiranagar 100ft Road</option>
                  <option value="HSR Layout Sector 1">HSR Layout Sector 1 Park</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="athlete@email.com" />
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={submit}>Add Subscriber</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
