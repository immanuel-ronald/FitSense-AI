import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/login.css';

export default function Login() {
  const { login, register } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegistering) {
        await register({ name, email: username, password, phone });
        window.history.replaceState({}, '', '/customer');
      } else {
        const user = await login(username, password);
        window.history.replaceState({}, '', user.role === 'customer' ? '/customer' : '/');
      }
      window.location.reload();
    } catch (authError) {
      setError(authError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-panel">
        <p className="login-kicker">RefuelHub {isRegistering ? 'customer app' : 'vendor console'}</p>
        <h1>{isRegistering ? 'Join the run.' : 'Start the route.'}</h1>
        <p className="login-copy">
          {isRegistering ? 'Create a runner account to pre-order, track pickups, and earn rewards.' : 'Sign in to coordinate stops, orders, and the morning run.'}
        </p>
        <form onSubmit={handleSubmit}>
          {isRegistering && <>
            <label htmlFor="name">Full name</label>
            <input id="name" value={name} onChange={event => setName(event.target.value)} autoComplete="name" required />
            <label htmlFor="phone">Phone number</label>
            <input id="phone" value={phone} onChange={event => setPhone(event.target.value)} autoComplete="tel" required />
          </>}
          <label htmlFor="username">{isRegistering ? 'Email address' : 'Username or email'}</label>
          <input id="username" type={isRegistering ? 'email' : 'text'} value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" required />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={isRegistering ? 'new-password' : 'current-password'} required />
          {error && <p className="login-error" role="alert">{error}</p>}
          <button type="submit" disabled={loading}>{loading ? 'Please wait...' : isRegistering ? 'Create customer account' : 'Sign in'}</button>
        </form>
        <div className="login-actions">
          <button type="button" className="login-link" onClick={() => { setIsRegistering(value => !value); setError(''); }}>
            {isRegistering ? 'Already have an account? Sign in' : 'Customer? Register or sign in'}
          </button>
          <button type="button" className="login-customer-button" onClick={() => { window.history.replaceState({}, '', '/customer'); window.location.reload(); }}>
            Open customer app
          </button>
        </div>
      </section>
    </main>
  );
}
