import React, { useState, useEffect } from 'react';

const API = 'http://localhost:5000/api';

function CalendarView({ selectedDate, onSelectDate, orderDates }) {
  const [viewMonth, setViewMonth] = useState(new Date());

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const monthStr = viewMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  const dateStr = (d) => {
    if (!d) return '';
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };

  return (
    <div style={{ background: 'var(--surface2)', borderRadius: 'var(--radius)', padding: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setViewMonth(new Date(year, month - 1, 1))} title="Previous month">‹</button>
        <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.1rem', letterSpacing: '2px' }}>{monthStr.toUpperCase()}</div>
        <button className="btn btn-ghost btn-sm" onClick={() => setViewMonth(new Date(year, month + 1, 1))} title="Next month">›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
        {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => (
          <div key={d} style={{ textAlign: 'center', fontFamily: 'Space Mono, monospace', fontSize: '0.65rem', color: 'var(--text-muted)', padding: '4px' }}>{d}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
        {cells.map((d, i) => {
          const ds = dateStr(d);
          const hasOrders = d && orderDates.has(ds);
          const isSelected = ds === selectedDate;
          const isToday = ds === new Date().toISOString().split('T')[0];
          return (
            <button
              key={i}
              onClick={() => d && onSelectDate(ds)}
              disabled={!d}
              title={d ? `Select date ${ds}` : ''}
              style={{
                padding: '8px 0',
                border: isSelected ? '2px solid var(--orange)' : isToday ? '1px solid rgba(255,92,0,0.4)' : '1px solid transparent',
                borderRadius: '6px',
                background: isSelected ? 'var(--orange-glow)' : 'transparent',
                color: d ? (isSelected ? 'var(--orange)' : 'var(--text)') : 'transparent',
                fontSize: '0.82rem',
                fontFamily: 'Space Mono, monospace',
                cursor: d ? 'pointer' : 'default',
                position: 'relative',
                transition: 'all 0.15s',
              }}
            >
              {d}
              {hasOrders && (
                <span style={{
                  position: 'absolute', bottom: '2px', left: '50%', transform: 'translateX(-50%)',
                  width: '5px', height: '5px', borderRadius: '50%',
                  background: 'var(--orange)', display: 'block'
                }} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Orders({ autoOpenModal, resetModalFlag }) {
  const [orders, setOrders] = useState([]);
  const [menu, setMenu] = useState([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [showModal, setShowModal] = useState(false);
  const [filterType, setFilterType] = useState('all'); // 'all', 'preorder', 'group'

  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    items: [],
    date: new Date().toISOString().split('T')[0],
    time: '06:30',
    type: 'preorder', // 'preorder' or 'instant'
    pickupTime: '06:45 AM',
    isGroupOrder: false,
    groupName: '',
    paymentMethod: 'UPI'
  });

  const fetchOrders = () => {
    fetch(`${API}/orders`).then(r => r.json()).then(setOrders).catch(() => {});
    fetch(`${API}/menu`).then(r => r.json()).then(setMenu).catch(() => {});
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    if (autoOpenModal) {
      setShowModal(true);
      if (resetModalFlag) resetModalFlag();
    }
  }, [autoOpenModal, resetModalFlag]);

  const orderDates = new Set(orders.map(o => o.date));
  let filteredOrders = orders.filter(o => o.date === selectedDate);
  if (filterType === 'preorder') filteredOrders = filteredOrders.filter(o => o.type === 'preorder');
  if (filterType === 'group') filteredOrders = filteredOrders.filter(o => o.isGroupOrder);

  const dayRevenue = filteredOrders.reduce((s, o) => s + (o.total || 0), 0);

  const toggleItem = (itemName) => {
    setForm(f => ({
      ...f,
      items: f.items.includes(itemName) ? f.items.filter(i => i !== itemName) : [...f.items, itemName]
    }));
  };

  const getItemPrice = (itemName) => {
    const found = menu.find(m => m.name === itemName);
    return found ? found.price : 100;
  };

  const calcTotal = () => {
    let subtotal = form.items.reduce((s, itemName) => s + getItemPrice(itemName), 0);
    // Apply 10% group order discount if selected
    if (form.isGroupOrder) subtotal = Math.round(subtotal * 0.9);
    return subtotal;
  };

  const submitOrder = async () => {
    if (!form.customerName || form.items.length === 0) return alert('Please enter customer name and select at least 1 menu item.');
    
    await fetch(`${API}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, total: calcTotal() })
    });
    
    setShowModal(false);
    setForm({
      customerName: '', phone: '', items: [],
      date: new Date().toISOString().split('T')[0], time: '06:30',
      type: 'preorder', pickupTime: '06:45 AM', isGroupOrder: false, groupName: '', paymentMethod: 'UPI'
    });
    fetchOrders();
  };

  const updateStatus = async (id, status) => {
    await fetch(`${API}/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchOrders();
  };

  const deleteOrder = async (id) => {
    if (!window.confirm('Delete this order record?')) return;
    await fetch(`${API}/orders/${id}`, { method: 'DELETE' });
    fetchOrders();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">ORDERS <span>& PRE-ORDERS</span></h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            Scheduled Run Club Pre-Orders & Razorpay Gateway Simulation
          </div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)} title="Click to schedule order">
          + New Order / Pre-Order
        </button>
      </div>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        {[
          { id: 'all', label: 'All Day Orders' },
          { id: 'preorder', label: '⏰ Pre-Orders Only' },
          { id: 'group', label: '👥 Group / Run Club Orders' },
        ].map(ft => (
          <button
            key={ft.id}
            onClick={() => setFilterType(ft.id)}
            className={`btn btn-sm ${filterType === ft.id ? 'btn-primary' : 'btn-ghost'}`}
          >
            {ft.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '20px', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <CalendarView selectedDate={selectedDate} onSelectDate={setSelectedDate} orderDates={orderDates} />
          
          <div className="section-card" style={{ padding: '16px' }}>
            <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>Selected Day Summary</div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.1rem', marginBottom: '4px' }}>
              {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
              <div>
                <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.8rem', color: 'var(--orange)' }}>{filteredOrders.length}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'Space Mono, monospace' }}>ORDERS</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.8rem', color: 'var(--green)' }}>₹{dayRevenue}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'Space Mono, monospace' }}>REVENUE</div>
              </div>
            </div>
          </div>
        </div>

        <div className="section-card">
          <div className="section-card-header">
            <div className="section-card-title">ORDERS FOR SELECTED DAY</div>
            <span style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
              {filteredOrders.length} records
            </span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📭</div>
              <div className="empty-text">No orders matched on this day</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time / Pickup</th>
                  <th>Customer</th>
                  <th>Items & Macros</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map(o => (
                  <tr key={o.id}>
                    <td>
                      <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.8rem', color: 'var(--text)' }}>
                        {o.pickupTime || o.time || '—'}
                      </div>
                      <span className={`badge ${o.type === 'preorder' ? 'badge-orange' : 'badge-blue'}`} style={{ fontSize: '0.65rem' }}>
                        {o.type === 'preorder' ? '⏰ Pre-Order' : '⚡ Instant'}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{o.customerName}</div>
                      {o.isGroupOrder && <div style={{ fontSize: '0.72rem', color: 'var(--orange)' }}>👥 {o.groupName || 'Group Order'}</div>}
                      {o.phone && (
                        <a href={`tel:${o.phone}`} className="phone-link" title="Click to call athlete">
                          📞 {o.phone}
                        </a>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-dim)', maxWidth: '200px' }}>
                      {(o.items || []).join(', ')}
                    </td>
                    <td style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.2rem', color: 'var(--green)' }}>
                      ₹{o.total}
                    </td>
                    <td>
                      <span className="badge badge-green">
                        💳 {o.paymentMethod || 'UPI'} (Paid)
                      </span>
                    </td>
                    <td>
                      <select
                        value={o.status}
                        onChange={e => updateStatus(o.id, e.target.value)}
                        style={{ width: 'auto', padding: '4px 8px', fontSize: '0.75rem', background: 'var(--surface3)' }}
                        title="Click to change status"
                      >
                        <option value="pending">⏳ Pending</option>
                        <option value="completed">✅ Completed</option>
                        <option value="cancelled">❌ Cancelled</option>
                      </select>
                    </td>
                    <td>
                      <button className="btn btn-danger btn-sm" onClick={() => deleteOrder(o.id)} title="Delete order record">✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* New Order Modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="modal" style={{ maxWidth: '580px' }}>
            <div className="modal-title">NEW ORDER / PRE-ORDER</div>
            
            <div className="form-grid">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Order Mode</label>
                  <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                    <option value="preorder">⏰ Pre-Order (Night Before / Scheduled)</option>
                    <option value="instant">⚡ Instant Truck Order</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Scheduled Pickup Time</label>
                  <input value={form.pickupTime} onChange={e => setForm(f => ({ ...f, pickupTime: e.target.value }))} placeholder="06:30 AM" />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Customer Name *</label>
                  <input value={form.customerName} onChange={e => setForm(f => ({ ...f, customerName: e.target.value }))} placeholder="Athlete / Captain name" />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone Number *</label>
                  <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="9876543210" />
                </div>
              </div>

              {/* Group Order Checkbox */}
              <div style={{ background: 'var(--surface2)', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={form.isGroupOrder}
                    onChange={e => setForm(f => ({ ...f, isGroupOrder: e.target.checked }))}
                  />
                  <span>👥 This is a Run Club / Group Order (Applies 10% Discount)</span>
                </label>
                {form.isGroupOrder && (
                  <input
                    style={{ marginTop: '8px' }}
                    value={form.groupName}
                    onChange={e => setForm(f => ({ ...f, groupName: e.target.value }))}
                    placeholder="Enter Run Club Name (e.g. Bengaluru Runners 10K Team)"
                  />
                )}
              </div>

              {/* Menu Items Picker with Nutrition Macros */}
              <div className="form-group">
                <label className="form-label">Select Nutrition Items *</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px', maxHeight: '180px', overflowY: 'auto' }}>
                  {menu.map(item => {
                    const isSelected = form.items.includes(item.name);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleItem(item.name)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.78rem',
                          textAlign: 'left',
                          border: isSelected ? '1px solid var(--orange)' : '1px solid var(--border)',
                          background: isSelected ? 'var(--orange-glow)' : 'var(--surface3)',
                          color: isSelected ? 'var(--orange)' : 'var(--text)',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ fontWeight: 'bold' }}>{item.icon} {item.name}</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                          <span>₹{item.price}</span>
                          <span>{item.protein} P | {item.calories} kcal</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Method Gateway Simulator */}
              <div className="form-group">
                <label className="form-label">Payment Gateway</label>
                <select value={form.paymentMethod} onChange={e => setForm(f => ({ ...f, paymentMethod: e.target.value }))}>
                  <option value="UPI">📱 Razorpay UPI / GPay (Instant Confirmation)</option>
                  <option value="Card">💳 Credit / Debit Card</option>
                  <option value="Cash">💵 Cash on Pickup</option>
                </select>
              </div>

              {form.items.length > 0 && (
                <div style={{
                  display: 'flex',
                  justify: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface2)',
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)'
                }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                    {form.items.length} items selected {form.isGroupOrder && '(10% Club Discount applied!)'}
                  </div>
                  <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.6rem', color: 'var(--green)' }}>
                    Total: ₹{calcTotal()}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={submitOrder}>Submit & Pay Order</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
