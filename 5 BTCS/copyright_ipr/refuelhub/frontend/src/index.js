import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/global.css';
import App from './App';
import { AuthProvider } from './context/AuthContext';

const API_BASE = 'http://localhost:5000/api';
const originalFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
	const url = typeof input === 'string' ? input : input.url;
	if (!url.startsWith(API_BASE)) return originalFetch(input, init);

	const headers = new Headers(init.headers || (typeof input === 'object' ? input.headers : undefined));
	const token = localStorage.getItem('refuel_token');
	if (token) headers.set('Authorization', `Bearer ${token}`);

	return originalFetch(input, { ...init, headers }).then(response => {
		if (response.status === 401 && !url.endsWith('/auth/login')) {
			localStorage.removeItem('refuel_token');
			localStorage.removeItem('refuel_user');
			if (window.location.pathname !== '/login') window.history.replaceState({}, '', '/login');
			window.dispatchEvent(new Event('refuel-auth-expired'));
		}
		return response;
	});
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<React.StrictMode><AuthProvider><App /></AuthProvider></React.StrictMode>);
