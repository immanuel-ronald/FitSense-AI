import React, { useState, useEffect } from 'react';
import RazorpayModal from '../components/RazorpayModal';

const API = 'http://localhost:5000/api';

export default function CustomerApp({ currentUser, onSwitchToVendor }) {
  const [activeTab, setActiveTab] = useState('menu');
  const [menu, setMenu] = useState([]);
  const [cart, setCart] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [locationData, setLocationData] = useState(null);
  const [memberInfo, setMemberInfo] = useState(null);

  // Form states
  const [pickupStop, setPickupStop] = useState('Cubbon Park Main Gate');
  const [pickupTime, setPickupTime] = useState('06:30 AM');
  const [isGroupOrder, setIsGroupOrder] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [showRazorpay, setShowRazorpay] = useState(false);

  useEffect(() => {
    fetch(`${API}/menu`).then(r => r.json()).then(setMenu).catch(() => {});
    fetch(`${API}/location`).then(r => r.json()).then(setLocationData).catch(() => {});
    fetchOrders();
    fetchMembers();
  }, [currentUser]);

  const fetchOrders = () => {
    const name = currentUser?.name || 'Arjun Mehta';
    fetch(`${API}/orders?customerName=${encodeURIComponent(name)}`)
      .then(r => r.json())
      .then(setMyOrders)
      .catch(() => {});
  };

  const fetchMembers = () => {
    fetch(`${API}/members`)
      .then(r => r.json())
      .then(data => {
        const found = data.find(m => m.name.toLowerCase() === (currentUser?.name || 'Arjun Mehta').toLowerCase());
        if (found) setMemberInfo(found);
      })
      .catch(() => {});
  };

  const addToCart = (item) => {
    setCart(c => {
      const existing = c.find(i => i.id === item.id);
      if (existing) {
        return c.map(i => i.id === item.id ? { ...i, qty: i.qty + 1 } : i);
      }
      return [...c, { ...item, qty: 1 }];
    });
  };

  const removeFromCart = (id) => {
    setCart(c => c.filter(i => i.id !== id));
  };

  const updateCartQty = (id, delta) => {
    setCart(c => c.map(i => {
      if (i.id === id) {
        const newQty = i.qty + delta;
        return newQty > 0 ? { ...i, qty: newQty } : null;
      }
      return i;
    }).filter(Boolean));
  };

  const rawSubtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const discountAmount = isGroupOrder ? Math.round(rawSubtotal * 0.1) : 0;
  const finalTotal = rawSubtotal - discountAmount;

  const handlePaymentSuccess = async (paymentDetails) => {
    const orderPayload = {
      customerName: currentUser?.name || 'Arjun Mehta',
      phone: currentUser?.phone || '9876543210',
      items: cart.map(i => `${i.name} (x${i.qty})`),
      total: finalTotal,
      type: 'preorder',
      pickupTime,
      pickupStop,
      isGroupOrder,
      groupName: isGroupOrder ? groupName : '',
      paymentMethod: paymentDetails.paymentMethod,
      paymentStatus: 'paid',
      paymentTxnId: paymentDetails.paymentTxnId,
      status: 'pending'
    };

    await fetch(`${API}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderPayload)
    });

    setCart([]);
    fetchOrders();
    fetchMembers();
    setActiveTab('orders');
    alert('Order Placed & Payment Verified via Razorpay!');
  };

  return (
    <div style={{ maxWidth: '500px', margin: '0 auto', background: 'var(--bg)', minHeight: '100vh', paddingBottom: '80px' }}>
      {/* Mobile Top Bar Header */}
      <div style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        padding: '16px 20px',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.4rem', color: 'var(--orange)', letterSpacing: '1px', lineHeight: 1 }}>
              REFUELHUB
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
              ATHLETE CUSTOMER APP
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onSwitchToVendor && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={onSwitchToVendor}
              style={{ fontSize: '0.72rem' }}
              title="Switch to Vendor Crew Dashboard"
            >
              Crew Portal
            </button>
          )}
          <span className="badge badge-green" style={{ fontSize: '0.65rem' }}>
            {currentUser?.name?.split(' ')[0] || 'Athlete'}
          </span>
        </div>
      </div>

      {/* Main Page Views */}
      <div style={{ padding: '16px' }}>

        {/* VIEW 1: MENU BROWSE */}
        {activeTab === 'menu' && (
          <div>
            {/* Live Stop Banner */}
            <div
              onClick={() => setActiveTab('tracker')}
              style={{
                background: 'linear-gradient(135deg, var(--surface) 0%, rgba(255,92,0,0.15) 100%)',
                border: '1px solid var(--orange)',
                borderRadius: 'var(--radius)',
                padding: '14px 16px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="status-dot" />
                <div>
                  <div style={{ fontWeight: 'bold', fontSize: '0.88rem', color: 'var(--orange)' }}>
                    CURRENT STOP: {locationData?.location?.activeStopName || 'Cubbon Park'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
                    {locationData?.location?.weatherCondition || 'Clear Weather'}
                  </div>
                </div>
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--orange)' }}>Track</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.5rem', letterSpacing: '1px' }}>
                SPORTS NUTRITION MENU
              </div>
              <span className="badge badge-orange">{menu.length} ITEMS</span>
            </div>

            {/* Menu Items Grid */}
            <div style={{ display: 'grid', gap: '12px' }}>
              {['Snacks & Quick Bites', 'Healthy Drinks', 'Shakes & Refuel Blends', 'Meals & Bowls'].map(category => (
                <section key={category} className="menu-category">
                  <h3>{category}</h3>
                  {menu.filter(item => item.category === category).map(item => (
                    <div key={item.id} className="menu-row">
                      <div>
                        <div className="menu-item-name">{item.name}</div>
                        <div className="menu-item-meta">{item.protein} protein | {item.calories} kcal</div>
                      </div>
                      <div className="menu-item-action">
                        <span className="menu-item-price">₹{item.price}</span>
                        <button className="btn btn-primary btn-sm" onClick={() => addToCart(item)}>Add to Cart</button>
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 2: CART & CHECKOUT */}
        {activeTab === 'cart' && (
          <div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.5rem', letterSpacing: '1px', marginBottom: '14px' }}>
              YOUR PRE-ORDER CART
            </div>

            {cart.length === 0 ? (
              <div className="empty-state">
                <div className="empty-text">Your cart is empty. Add items from the menu!</div>
                <button className="btn btn-primary" onClick={() => setActiveTab('menu')} style={{ marginTop: '14px' }}>
                  Browse Menu
                </button>
              </div>
            ) : (
              <div className="form-grid">
                {/* Cart Items */}
                <div className="section-card" style={{ padding: '14px' }}>
                  {cart.map(item => (
                    <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                      <div>
                        <div style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{item.name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>₹{item.price} x {item.qty}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => updateCartQty(item.id, -1)}>-</button>
                        <span style={{ fontFamily: 'Space Mono, monospace', fontWeight: 'bold' }}>{item.qty}</span>
                        <button className="btn btn-ghost btn-sm" onClick={() => updateCartQty(item.id, 1)}>+</button>
                        <button className="btn btn-danger btn-sm" onClick={() => removeFromCart(item.id)}>Remove</button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pickup Options */}
                <div className="section-card" style={{ padding: '14px' }}>
                  <div className="section-card-title" style={{ fontSize: '1rem', marginBottom: '10px' }}>PICKUP DETAILS</div>
                  
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label className="form-label">Pickup Truck Stop</label>
                    <select value={pickupStop} onChange={e => setPickupStop(e.target.value)}>
                      <option value="Cubbon Park Main Gate">Cubbon Park Main Gate (05:30 - 07:15 AM)</option>
                      <option value="Kanteerava Stadium Track">Kanteerava Stadium Track (07:30 - 09:00 AM)</option>
                      <option value="Indiranagar 100ft Road">Indiranagar 100ft Road (09:30 - 11:30 AM)</option>
                      <option value="HSR Layout Sector 1">HSR Layout Sector 1 Park (05:00 - 07:30 PM)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Scheduled Pickup Time</label>
                    <input value={pickupTime} onChange={e => setPickupTime(e.target.value)} placeholder="06:30 AM" />
                  </div>
                </div>

                {/* Group Order Toggle */}
                <div className="section-card" style={{ padding: '14px', background: 'var(--surface2)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="checkbox"
                      checked={isGroupOrder}
                      onChange={e => setIsGroupOrder(e.target.checked)}
                    />
                    <span>Apply 10% Run Club Group Order Discount</span>
                  </label>
                  {isGroupOrder && (
                    <input
                      style={{ marginTop: '8px' }}
                      placeholder="Run Club Name (e.g. Bengaluru Runners)"
                      value={groupName}
                      onChange={e => setGroupName(e.target.value)}
                    />
                  )}
                </div>

                {/* Bill Summary */}
                <div className="section-card" style={{ padding: '16px', background: 'linear-gradient(135deg, var(--surface) 0%, rgba(0,230,118,0.08) 100%)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                    <span>Subtotal</span>
                    <span>₹{rawSubtotal}</span>
                  </div>
                  {isGroupOrder && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--green)', marginBottom: '4px' }}>
                      <span>Run Club Discount (10%)</span>
                      <span>-₹{discountAmount}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '8px', marginTop: '6px' }}>
                    <span style={{ fontWeight: 'bold' }}>Total Payable</span>
                    <span style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.6rem', color: 'var(--green)' }}>₹{finalTotal}</span>
                  </div>
                </div>

                <button
                  className="btn btn-primary"
                  onClick={() => setShowRazorpay(true)}
                  style={{ width: '100%', padding: '14px', fontSize: '1rem', justifyContent: 'center' }}
                >
                  Pay ₹{finalTotal} via Razorpay UPI
                </button>
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: MY ORDERS */}
        {activeTab === 'orders' && (
          <div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.5rem', letterSpacing: '1px', marginBottom: '14px' }}>
              MY ORDERS & LIVE TRACKING
            </div>

            {myOrders.length === 0 ? (
              <div className="empty-state">No order history yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {myOrders.map(o => (
                  <div key={o.id} className="section-card" style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.75rem', color: 'var(--orange)' }}>
                        {o.id}
                      </span>
                      <span className={`badge ${o.status === 'completed' ? 'badge-green' : o.status === 'preparing' ? 'badge-yellow' : 'badge-orange'}`}>
                        {o.status.toUpperCase()}
                      </span>
                    </div>

                    <div style={{ fontWeight: 'bold', fontSize: '0.95rem', marginBottom: '4px' }}>
                      {(o.items || []).join(', ')}
                    </div>

                    <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginBottom: '8px' }}>
                      Pickup: {o.pickupStop || 'Cubbon Park'} | Time: {o.pickupTime || o.time}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--green)', fontFamily: 'Space Mono, monospace' }}>
                        {o.paymentMethod} ({o.paymentStatus})
                      </span>
                      <span style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.3rem', color: 'var(--green)' }}>
                        ₹{o.total}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 4: LIVE TRUCK TRACKER */}
        {activeTab === 'tracker' && (
          <div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.5rem', letterSpacing: '1px', marginBottom: '14px' }}>
              LIVE TRUCK GPS TRACKER
            </div>

            <div className="section-card" style={{ padding: '16px', background: 'linear-gradient(135deg, var(--surface) 0%, rgba(255,92,0,0.1) 100%)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: 'var(--orange)' }}>
                    {locationData?.location?.activeStopName || 'Cubbon Park Main Gate'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
                    Status: {locationData?.location?.status} ({locationData?.location?.speed})
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>WEATHER</div>
                  <div style={{ fontSize: '0.85rem' }}>{locationData?.location?.weatherCondition}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>COLD CHAIN FRIDGE</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--green)', fontWeight: 'bold' }}>
                    {locationData?.location?.coldChainTemp} (Optimal)
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 5: REWARDS & STREAKS */}
        {activeTab === 'rewards' && (
          <div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.5rem', letterSpacing: '1px', marginBottom: '14px' }}>
              HABIT STREAKS & REWARDS
            </div>

            <div className="section-card" style={{ padding: '20px', textAlign: 'center', background: 'linear-gradient(135deg, var(--surface) 0%, rgba(255,92,0,0.15) 100%)' }}>
              <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '2.2rem', color: 'var(--orange)' }}>
                {memberInfo?.streakCount || 4} RUN STREAK
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', marginBottom: '14px' }}>
                Every 5th run meet unlocks 1 FREE Whey Shake!
              </div>

              {(memberInfo?.freeRewardsAvailable || 0) > 0 ? (
                <span className="badge badge-green" style={{ fontSize: '0.85rem', padding: '6px 14px' }}>
                  1 FREE SHAKE UNLOCKED!
                </span>
              ) : (
                <div style={{ fontSize: '0.75rem', color: 'var(--yellow)', fontFamily: 'Space Mono, monospace' }}>
                  1 more run meet to unlock free reward!
                </div>
              )}
            </div>

            <div className="section-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-dim)' }}>My Referral Code</span>
                <span className="badge badge-orange" style={{ fontSize: '0.85rem' }}>{memberInfo?.referralCode || 'ARJUN-RUNS'}</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Share with fellow runners. Gives both ₹50 off on next shake order!
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <div style={{
        position: 'fixed',
        bottom: 0, left: 0, right: 0,
        maxWidth: '500px',
        margin: '0 auto',
        background: 'var(--surface)',
        borderTop: '1px solid var(--border)',
        display: 'grid',
        gridTemplateColumns: 'repeat(5, 1fr)',
        padding: '8px 0',
        zIndex: 1000
      }}>
        {[
          { id: 'menu', label: 'Menu' },
          { id: 'cart', label: 'Cart', badge: cart.length > 0 ? cart.reduce((s, i) => s + i.qty, 0) : null },
          { id: 'orders', label: 'Orders' },
          { id: 'tracker', label: 'Tracker' },
          { id: 'rewards', label: 'Streaks' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              background: 'transparent',
              border: 'none',
              color: activeTab === t.id ? 'var(--orange)' : 'var(--text-dim)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '2px',
              fontSize: '0.72rem',
              cursor: 'pointer',
              position: 'relative'
            }}
          >
            <span>{t.label}</span>
            {t.badge && (
              <span style={{
                position: 'absolute', top: '2px', right: '16px',
                background: 'var(--orange)', color: '#fff',
                borderRadius: '50%', width: '16px', height: '16px',
                fontSize: '0.6rem', fontWeight: 'bold',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Razorpay Gateway Simulator Modal */}
      <RazorpayModal
        isOpen={showRazorpay}
        onClose={() => setShowRazorpay(false)}
        amount={finalTotal}
        orderDetails={{ customerName: currentUser?.name || 'Arjun Mehta', phone: currentUser?.phone || '9876543210' }}
        onPaymentSuccess={handlePaymentSuccess}
      />
    </div>
  );
}
