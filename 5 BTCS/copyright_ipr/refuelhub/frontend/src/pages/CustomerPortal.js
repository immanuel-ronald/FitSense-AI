import React, { useEffect, useMemo, useState } from 'react';
import RazorpayModal from '../components/RazorpayModal';
import { API } from '../config';
const CATEGORIES = ['Snacks & Quick Bites', 'Healthy Drinks', 'Shakes & Refuel Blends', 'Meals & Bowls'];

export default function CustomerPortal({ onBack, currentUser, onOpenAuth, onLogout }) {
  const [activeTab, setActiveTab] = useState('menu');
  const [menu, setMenu] = useState([]);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [location, setLocation] = useState(null);
  const [showPayment, setShowPayment] = useState(false);
  const [pickupStop, setPickupStop] = useState('Cubbon Park Main Gate');
  const [pickupTime, setPickupTime] = useState('06:30 AM');

  useEffect(() => {
    fetch(`${API}/menu`).then(response => response.json()).then(setMenu).catch(() => {});
    fetch(`${API}/location`).then(response => response.json()).then(data => setLocation(data.location)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    fetch(`${API}/orders?customerName=${encodeURIComponent(currentUser.name)}`)
      .then(response => response.json()).then(setOrders).catch(() => {});
  }, [currentUser]);

  const subtotal = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.qty, 0), [cart]);
  const addItem = item => setCart(items => {
    const existing = items.find(entry => entry.id === item.id);
    return existing ? items.map(entry => entry.id === item.id ? { ...entry, qty: entry.qty + 1 } : entry) : [...items, { ...item, qty: 1 }];
  });
  const updateQuantity = (id, delta) => setCart(items => items.map(item => item.id === id ? { ...item, qty: item.qty + delta } : item).filter(item => item.qty > 0));

  const handlePaymentSuccess = async payment => {
    await fetch(`${API}/orders`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: currentUser.name, phone: currentUser.phone || '', items: cart.map(item => `${item.name} (x${item.qty})`), total: subtotal, type: 'preorder', pickupStop, pickupTime, paymentMethod: payment.paymentMethod, paymentStatus: 'paid', paymentTxnId: payment.paymentTxnId, status: 'pending' })
    });
    setCart([]); setShowPayment(false); setActiveTab('orders');
    fetch(`${API}/orders?customerName=${encodeURIComponent(currentUser.name)}`).then(response => response.json()).then(setOrders).catch(() => {});
  };
  const openCheckout = () => currentUser ? setShowPayment(true) : onOpenAuth();

  return (
    <div className="customer-portal customer-portal-mobile">
      <header className="customer-app-header">
        <div><div className="customer-app-brand">REFUELHUB</div><div className="customer-app-subtitle">ATHLETE CUSTOMER APP</div></div>
        <div className="customer-app-actions">
          {currentUser ? <><span className="customer-user-name">{currentUser.name.split(' ')[0]}</span><button className="btn btn-ghost btn-sm" onClick={onLogout}>Sign out</button></> : <button className="btn btn-primary btn-sm" onClick={onOpenAuth}>Sign in / Sign up</button>}
          <button className="btn btn-ghost btn-sm" onClick={onBack}>Crew Portal</button>
        </div>
      </header>

      <div className="customer-portal-body">
        {activeTab === 'menu' && <>
          <button className="customer-stop-banner" onClick={() => setActiveTab('tracker')}><span><strong>Current stop</strong>{location?.activeStopName || 'Cubbon Park Main Gate'}</span><span className="customer-stop-status">{location?.status || 'Serving'} &gt;</span></button>
          <div className="customer-menu-heading"><div><span className="customer-kicker">Fresh fuel for your next run</span><h1>Hermanos Menu</h1></div><span className="badge badge-orange">{menu.length} ITEMS</span></div>
          {CATEGORIES.map(category => <section key={category} className="customer-menu-section"><h2>{category}</h2>{menu.filter(item => item.category === category).map(item => <div className="customer-menu-item" key={item.id}><div><strong className="customer-menu-name">{item.name}</strong><small>{item.protein} protein | {item.calories} kcal</small></div><strong>₹{item.price}</strong><button className="btn btn-primary btn-sm" onClick={() => addItem(item)}>Add to Cart</button></div>)}</section>)}
        </>}

        {activeTab === 'cart' && <section className="customer-cart customer-cart-page"><div className="customer-section-heading"><h1>Your Cart</h1><span>{cart.length} products</span></div>{cart.length === 0 ? <p>Your cart is empty. Browse the menu to add items.</p> : cart.map(item => <div className="customer-cart-row" key={item.id}><span>{item.name}<small>₹{item.price} each</small></span><div className="customer-quantity"><button onClick={() => updateQuantity(item.id, -1)}>-</button><b>{item.qty}</b><button onClick={() => updateQuantity(item.id, 1)}>+</button></div><strong>₹{item.price * item.qty}</strong></div>)}{cart.length > 0 && <><div className="customer-cart-total"><span>Total</span><strong>₹{subtotal}</strong></div><div className="customer-checkout-fields"><label>Pickup stop<select value={pickupStop} onChange={event => setPickupStop(event.target.value)}><option>Cubbon Park Main Gate</option><option>Kanteerava Stadium Track</option><option>Indiranagar 100ft Road</option><option>HSR Layout Sector 1</option></select></label><label>Pickup time<input value={pickupTime} onChange={event => setPickupTime(event.target.value)} /></label></div><button className="btn btn-primary customer-pay-button" onClick={openCheckout}>Pay ₹{subtotal} securely</button></>}</section>}

        {activeTab === 'orders' && <section><div className="customer-section-heading"><h1>My Orders</h1><span>Order history</span></div>{orders.length === 0 ? <div className="empty-state">Sign in and place an order to see it here.</div> : orders.map(order => <article className="customer-order-card" key={order.id}><div><b>{order.id.slice(0, 8)}</b><span className="badge badge-green">{order.status}</span></div><p>{order.items.join(', ')}</p><small>Pickup: {order.pickupStop || 'Cubbon Park'} at {order.pickupTime || order.time}</small><strong>₹{order.total}</strong></article>)}</section>}
        {activeTab === 'tracker' && <section><div className="customer-section-heading"><h1>Live Tracker</h1><span>{location?.status || 'Serving'}</span></div><div className="customer-tracker-card"><strong>{location?.activeStopName || 'Cubbon Park Main Gate'}</strong><p>Pickup truck is currently serving this stop.</p><div><span>Weather</span><b>{location?.weatherCondition || 'Clear Weather'}</b></div><div><span>Cold chain</span><b>{location?.coldChainTemp || '3.8°C'} Optimal</b></div></div></section>}
        {activeTab === 'rewards' && <section><div className="customer-section-heading"><h1>Streaks</h1><span>Rewards</span></div><div className="customer-reward-card"><strong>4 RUN STREAK</strong><p>Every 5th run meet unlocks 1 free shake.</p><button className="btn btn-primary" onClick={() => setActiveTab('menu')}>Order your next refuel</button></div></section>}
      </div>

      <nav className="customer-bottom-nav">{[['menu', 'Menu'], ['cart', `Cart${cart.length ? ` (${cart.reduce((sum, item) => sum + item.qty, 0)})` : ''}`], ['orders', 'Orders'], ['tracker', 'Tracker'], ['rewards', 'Streaks']].map(([id, label]) => <button className={activeTab === id ? 'active' : ''} key={id} onClick={() => setActiveTab(id)}>{label}</button>)}</nav>
      <RazorpayModal isOpen={showPayment} onClose={() => setShowPayment(false)} amount={subtotal} orderDetails={currentUser} onPaymentSuccess={handlePaymentSuccess} />
    </div>
  );
}
