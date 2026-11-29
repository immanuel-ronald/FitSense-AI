import React, { createContext, useContext, useState } from 'react';
import { API } from '../config';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('refuel_user')) || null;
    } catch {
      return null;
    }
  });

  const login = async (username, password) => {
    const response = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await response.json();
    if (!response.ok) {
      const message = data.errors?.map(error => error.message).join(' ') || data.error || 'Login failed.';
      throw new Error(message);
    }
    localStorage.setItem('refuel_token', data.token);
    localStorage.setItem('refuel_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const register = async ({ name, email, password, phone }) => {
    const response = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, phone })
    });
    const data = await response.json();
    if (!response.ok) {
      const message = data.errors?.map(error => error.message).join(' ') || data.error || 'Registration failed.';
      throw new Error(message);
    }
    localStorage.setItem('refuel_token', data.token);
    localStorage.setItem('refuel_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('refuel_token');
    localStorage.removeItem('refuel_user');
    setUser(null);
    window.history.replaceState({}, '', '/login');
  };

  return <AuthContext.Provider value={{ user, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
