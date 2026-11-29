import React, { useState } from 'react';
import Dashboard from './pages/Dashboard';
import LiveLocation from './pages/LiveLocation';
import Orders from './pages/Orders';
import Members from './pages/Members';
import Partners from './pages/Partners';
import Analytics from './pages/Analytics';
import VendorChat from './pages/VendorChat';
import CustomerPortal from './pages/CustomerPortal';
import LoginModal from './components/LoginModal';
import Landing from './pages/Landing';
import './styles/app.css';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '⚡' },
  { id: 'location', label: 'Live GPS Location', icon: '📍', badge: 'LIVE' },
  { id: 'orders', label: 'Orders & Pre-Orders', icon: '📋' },
  { id: 'members', label: 'Members & Streaks', icon: '🏃' },
  { id: 'partners', label: 'Partners & Clubs', icon: '🤝' },
  { id: 'analytics', label: 'Unit Economics', icon: '📊' },
  { id: 'chat', label: 'Crew Live Chat', icon: '💬' },
];

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [autoOpenOrderModal, setAutoOpenOrderModal] = useState(false);
  const [autoOpenMemberModal, setAutoOpenMemberModal] = useState(false);
  const [initialFilter, setInitialFilter] = useState('');
  const [showCustomerPortal, setShowCustomerPortal] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('refuel_user')) || null; } catch (error) { return null; }
  });
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showLanding, setShowLanding] = useState(() => window.location.pathname === '/' || window.location.pathname === '');

  const handleLogout = () => {
    localStorage.removeItem('refuel_token');
    localStorage.removeItem('refuel_user');
    setCurrentUser(null);
  };

  const navigateTo = (targetPage, options = {}) => {
    setPage(targetPage);
    if (options.openOrderModal) setAutoOpenOrderModal(true);
    if (options.openMemberModal) setAutoOpenMemberModal(true);
    if (options.filter) setInitialFilter(options.filter);
  };

  const pages = {
    dashboard: <Dashboard onNavigate={navigateTo} />,
    location: <LiveLocation onNavigate={navigateTo} />,
    orders: <Orders autoOpenModal={autoOpenOrderModal} resetModalFlag={() => setAutoOpenOrderModal(false)} onNavigate={navigateTo} />,
    members: <Members autoOpenModal={autoOpenMemberModal} resetModalFlag={() => setAutoOpenMemberModal(false)} initialFilter={initialFilter} onNavigate={navigateTo} />,
    partners: <Partners initialFilter={initialFilter} onNavigate={navigateTo} />,
    analytics: <Analytics onNavigate={navigateTo} />,
    chat: <VendorChat />
  };

  if (showLanding) {
    return (
      <>
        <Landing
          onOpenCustomer={() => {
            setShowLanding(false);
            setShowCustomerPortal(true);
            window.history.pushState({}, '', '/customer');
          }}
          onOpenCrew={() => {
            setShowLanding(false);
            setShowCustomerPortal(false);
            window.history.pushState({}, '', '/crew');
          }}
          onOpenAuth={() => setShowLoginModal(true)}
        />
        <LoginModal
          isOpen={showLoginModal}
          onClose={() => setShowLoginModal(false)}
          onLoginSuccess={user => {
            setCurrentUser(user);
            setShowLanding(false);
            setShowCustomerPortal(user.role !== 'vendor');
          }}
        />
      </>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button
          className="sidebar-brand-btn"
          onClick={() => setPage('dashboard')}
          title="Click to return to Dashboard"
        >
          <div className="sidebar-brand">
            <span className="brand-icon">🚚</span>
            <div>
              <div className="brand-name">REFUEL</div>
              <div className="brand-sub">HUB</div>
            </div>
          </div>
        </button>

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
              <span className="nav-icon">{n.icon}</span>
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
        <div className="portal-switch-bar">
          <span>Serving runners and fitness communities around Bengaluru</span>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCustomerPortal(true)}>
            Open customer portal
          </button>
        </div>
        {showCustomerPortal ? (
          <CustomerPortal
            onBack={() => setShowCustomerPortal(false)}
            currentUser={currentUser}
            onOpenAuth={() => setShowLoginModal(true)}
            onLogout={handleLogout}
          />
        ) : (pages[page] || <Dashboard onNavigate={navigateTo} />)}
      </main>

      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onLoginSuccess={user => setCurrentUser(user)}
      />
    </div>
  );
}
