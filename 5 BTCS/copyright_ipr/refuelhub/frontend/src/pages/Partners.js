import React, { useState, useEffect } from 'react';

const API = 'http://localhost:5000/api';

const PARTNER_TYPES = ['Run Club', 'Nutrition Brand', 'Event Organizer', 'Gym / Academy', 'Sponsor', 'Other'];

const typeColor = (type) => {
  const map = {
    'Run Club': 'badge-green',
    'Nutrition Brand': 'badge-orange',
    'Event Organizer': 'badge-blue',
    'Gym / Academy': 'badge-yellow',
    'Sponsor': 'badge-red',
  };
  return map[type] || 'badge-yellow';
};

export default function Partners({ initialFilter }) {
  const [partners, setPartners] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editPartner, setEditPartner] = useState(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(initialFilter || 'all');
  const [form, setForm] = useState({
    name: '', contactPerson: '', phone: '', email: '',
    type: 'Run Club', notes: '', preferredStop: 'Cubbon Park Main Gate', discountRate: '10% Group Discount'
  });

  const fetchPartners = () => {
    fetch(`${API}/partners`).then(r => r.json()).then(setPartners).catch(() => {});
  };

  useEffect(() => { fetchPartners(); }, []);

  const filtered = partners.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.contactPerson || '').toLowerCase().includes(search.toLowerCase()) ||
      (p.type || '').toLowerCase().includes(search.toLowerCase());
    
    if (typeFilter === 'all') return matchesSearch;
    return matchesSearch && p.type === typeFilter;
  });

  const openAdd = () => {
    setEditPartner(null);
    setForm({
      name: '', contactPerson: '', phone: '', email: '',
      type: 'Run Club', notes: '', preferredStop: 'Cubbon Park Main Gate', discountRate: '10% Group Discount'
    });
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditPartner(p);
    setForm({
      name: p.name, contactPerson: p.contactPerson, phone: p.phone, email: p.email,
      type: p.type, notes: p.notes || '', preferredStop: p.preferredStop || 'Cubbon Park Main Gate',
      discountRate: p.discountRate || '10% Group Discount'
    });
    setShowModal(true);
  };

  const submit = async () => {
    if (!form.name || !form.phone) return alert('Name and phone are required.');
    if (editPartner) {
      await fetch(`${API}/partners/${editPartner.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
    } else {
      await fetch(`${API}/partners`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
    }
    setShowModal(false);
    fetchPartners();
  };

  const deletePartner = async (id) => {
    if (!window.confirm('Remove this partner record?')) return;
    await fetch(`${API}/partners/${id}`, { method: 'DELETE' });
    fetchPartners();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">BUSINESS <span>PARTNERS & CLUBS</span></h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            Run Club Captains, Event Organizers & Nutrition Suppliers
          </div>
        </div>
        <button className="btn btn-primary" onClick={openAdd} title="Click to add a business partner">
          + Add Partner / Club
        </button>
      </div>

      {/* 100% Clickable Partner Type Filter Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
        {PARTNER_TYPES.slice(0, 4).map(type => {
          const isActive = typeFilter === type;
          return (
            <div
              className="stat-card interactive-card"
              key={type}
              onClick={() => setTypeFilter(isActive ? 'all' : type)}
              style={{
                cursor: 'pointer',
                border: isActive ? '2px solid var(--orange)' : '1px solid var(--border)',
                background: isActive ? 'var(--orange-glow)' : 'var(--surface)'
              }}
              title={`Click to filter by ${type}`}
            >
              <div className="stat-icon">{type === 'Run Club' ? '🏃' : type === 'Nutrition Brand' ? '💊' : type === 'Event Organizer' ? '🏆' : '🏋️'}</div>
              <div className="stat-value">{partners.filter(p => p.type === type).length}</div>
              <div className="stat-label">{type}</div>
            </div>
          );
        })}
      </div>

      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">DIRECTORY ({filtered.length})</div>
          <input
            placeholder="Search partners..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ width: '240px' }}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state"><div className="empty-icon">🤝</div><div className="empty-text">No partners found</div></div>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {filtered.map(p => (
              <div key={p.id} className="interactive-card" style={{
                background: 'var(--surface2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: '16px 20px',
                display: 'grid',
                gridTemplateColumns: '1fr auto',
                gap: '12px',
                alignItems: 'center',
                transition: 'border-color 0.2s',
              }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '16px', alignItems: 'center' }}>
                  <div style={{
                    width: '48px', height: '48px',
                    borderRadius: '50%',
                    background: 'var(--orange-glow)',
                    border: '1px solid rgba(255,92,0,0.3)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.4rem',
                    flexShrink: 0,
                  }}>
                    {p.type === 'Run Club' ? '🏃' : p.type === 'Nutrition Brand' ? '💊' : p.type === 'Event Organizer' ? '🏆' : p.type === 'Gym / Academy' ? '🏋️' : '🤝'}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, fontSize: '1rem' }}>{p.name}</span>
                      <span className={`badge ${typeColor(p.type)}`}>{p.type}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', marginBottom: '4px' }}>
                      Contact Person: <strong style={{ color: 'var(--text)' }}>{p.contactPerson}</strong> | Stop: <strong style={{ color: 'var(--orange)' }}>{p.preferredStop || 'Cubbon Park'}</strong>
                    </div>
                    {p.notes && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>{p.notes}</div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ textAlign: 'right', marginRight: '4px' }}>
                    <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.8rem', color: 'var(--text)' }}>{p.phone}</div>
                    <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.email}</div>
                  </div>
                  <div className="contact-actions" style={{ gap: '6px' }}>
                    <a className="contact-btn contact-call" href={`tel:${p.phone}`} title="Call partner">📞</a>
                    <a className="contact-btn contact-wa" href={`https://wa.me/91${p.phone}`} target="_blank" rel="noreferrer" title="WhatsApp partner">💬</a>
                    {p.email && (
                      <a className="contact-btn contact-email" href={`mailto:${p.email}`} title="Email partner">✉️</a>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)} title="Edit partner">✏️</button>
                    <button className="btn btn-danger btn-sm" onClick={() => deletePartner(p.id)} title="Delete partner">✕</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <div className="modal-title">{editPartner ? 'EDIT PARTNER' : 'ADD PARTNER'}</div>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Business / Organization Name *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Bengaluru Runners Club" />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Contact Person</label>
                  <input value={form.contactPerson} onChange={e => setForm(f => ({ ...f, contactPerson: e.target.value }))} placeholder="Full name" />
                </div>
                <div className="form-group">
                  <label className="form-label">Partner Type</label>
                  <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                    {PARTNER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Phone *</label>
                  <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="9876543210" />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="partner@email.com" />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Preferred Stop Location</label>
                <input value={form.preferredStop} onChange={e => setForm(f => ({ ...f, preferredStop: e.target.value }))} placeholder="Cubbon Park Main Gate" />
              </div>
              <div className="form-group">
                <label className="form-label">Notes / Terms</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Notes about run meetups, bulk discounts..."
                  rows={3}
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={submit}>{editPartner ? 'Save Changes' : 'Add Partner'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
