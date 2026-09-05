import React, { useState, useEffect } from 'react';
import Dashboard from './pages/Dashboard';
import LiveLocation from './pages/LiveLocation';
import Orders from './pages/Orders';
import Members from './pages/Members';
import Partners from './pages/Partners';
import Analytics from './pages/Analytics';
import VendorChat from './pages/VendorChat';
import CustomerApp from './pages/CustomerApp';
import LoginModal from './components/LoginModal';
import Login from './pages/Login';
import { useAuth } from './context/AuthContext';
import './styles/app.css';

const NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'location', label: 'Live GPS Location', badge: 'LIVE' },
  { id: 'orders', label: 'Orders & Pre-Orders' },
  { id: 'members', label: 'Members & Streaks' },
  { id: 'partners', label: 'Partners & Clubs' },
  { id: 'analytics', label: 'Unit Economics' },
  { id: 'chat', label: 'Crew Live Chat' },
];

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [viewRole, setViewRole] = useState('vendor'); // 'vendor' or 'customer'
  const [showLoginModal, setShowLoginModal] = useState(false);
  const { user: currentUser, logout } = useAuth();

  const [autoOpenOrderModal, setAutoOpenOrderModal] = useState(false);
  const [autoOpenMemberModal, setAutoOpenMemberModal] = useState(false);
  const [initialFilter, setInitialFilter] = useState('');

  const handleLogout = () => {
    logout();
    setViewRole('vendor');
  };

  const navigateTo = (targetPage, options = {}) => {
    setPage(targetPage);
    if (options.openOrderModal) setAutoOpenOrderModal(true);
    if (options.openMemberModal) setAutoOpenMemberModal(true);
    if (options.filter) setInitialFilter(options.filter);
  };

  if (!currentUser || window.location.pathname === '/login') return <Login />;

  // Render Customer Portal View
  if (viewRole === 'customer') {
    return (
      <div style={{ background: '#0a0a0a', minHeight: '100vh' }}>
        {/* Top Role Switcher Header Bar */}
        <div style={{
          background: 'var(--surface2)',
          borderBottom: '1px solid var(--border)',
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.78rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="badge badge-orange">PORTAL VIEW</span>
            <span>Customer Mobile App</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setViewRole('vendor')}
              style={{ fontSize: '0.75rem', borderColor: 'var(--orange)', color: 'var(--orange)' }}
            >
              Switch to Vendor Dashboard
            </button>
            {currentUser ? (
              <button className="btn btn-danger btn-sm" onClick={handleLogout} style={{ fontSize: '0.72rem' }}>
                Logout ({currentUser.name.split(' ')[0]})
              </button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setShowLoginModal(true)} style={{ fontSize: '0.72rem' }}>
                Login
              </button>
            )}
          </div>
        </div>
        <CustomerApp
          currentUser={currentUser || { name: 'Arjun Mehta', phone: '9876543210', role: 'customer' }}
          onSwitchToVendor={() => setViewRole('vendor')}
        />
        <LoginModal
          isOpen={showLoginModal}
          onClose={() => setShowLoginModal(false)}
          onLoginSuccess={(user) => {
            setCurrentUser(user);
            if (user.role === 'customer') setViewRole('customer');
          }}
        />
      </div>
    );
  }

  const pages = {
    dashboard: <Dashboard onNavigate={navigateTo} />,
    location: <LiveLocation onNavigate={navigateTo} />,
    orders: <Orders autoOpenModal={autoOpenOrderModal} resetModalFlag={() => setAutoOpenOrderModal(false)} onNavigate={navigateTo} />,
    members: <Members autoOpenModal={autoOpenMemberModal} resetModalFlag={() => setAutoOpenMemberModal(false)} initialFilter={initialFilter} onNavigate={navigateTo} />,
    partners: <Partners initialFilter={initialFilter} onNavigate={navigateTo} />,
    analytics: <Analytics onNavigate={navigateTo} />,
    chat: <VendorChat />
  };

  return (
    <div className="app-shell">
      {/* Top Demo Bar */}
      <aside className="sidebar">
        <button
          className="sidebar-brand-btn"
          onClick={() => setPage('dashboard')}
          title="Click to return to Dashboard"
        >
          <div className="sidebar-brand">
            <div>
              <div className="brand-name">REFUEL</div>
              <div className="brand-sub">HUB VENDOR</div>
            </div>
          </div>
        </button>

        {/* User Status Card in Sidebar */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
          {currentUser ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 'bold', fontSize: '0.82rem', color: 'var(--orange)' }}>{currentUser.name}</div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', textTransform: 'uppercase' }}>{currentUser.role} Account</div>
              </div>
              <button className="btn btn-danger btn-sm" onClick={handleLogout} style={{ padding: '2px 6px', fontSize: '0.68rem' }}>✕</button>
            </div>
          ) : (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setShowLoginModal(true)}
              style={{ width: '100%', justifyContent: 'center', fontSize: '0.78rem' }}
            >
              Login / Signup
            </button>
          )}
        </div>

        {/* View Switcher Button */}
        <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)' }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setViewRole('customer')}
            style={{ width: '100%', justifyContent: 'center', fontSize: '0.75rem', borderColor: 'var(--green)', color: 'var(--green)' }}
            title="Switch to Customer Mobile App Portal"
          >
            Switch to Customer App
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV.map(n => (
            <button
              key={n.id}
              className={`nav-item ${page === n.id ? 'active' : ''}`}
              onClick={() => {
                setPage(n.id);
                setInitialFilter('');
              }}
              title={`View ${n.label}`}
            >
              <span className="nav-label">{n.label}</span>
              {n.badge && <span className="sidebar-badge">{n.badge}</span>}
              {page === n.id && <span className="nav-active-bar" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            onClick={() => setPage('location')}
            className="truck-status-btn"
            title="Click to view Live GPS Location & Route"
          >
            <div className="truck-status">
              <span className="status-dot" />
              <span>Cubbon Park (Live)</span>
            </div>
          </button>
        </div>
      </aside>

      <main className="main-content">
        {pages[page] || <Dashboard onNavigate={navigateTo} />}
      </main>

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          if (user.role === 'customer') setViewRole('customer');
        }}
      />
    </div>
  );
}
