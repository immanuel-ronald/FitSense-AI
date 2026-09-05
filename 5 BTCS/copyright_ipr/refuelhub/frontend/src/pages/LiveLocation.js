import React, { useState, useEffect, useRef } from 'react';

const API = 'http://localhost:5000/api';

export default function LiveLocation({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const mapContainerRef = useRef(null);
  const leafletMapRef = useRef(null);
  const markerRef = useRef(null);

  const fetchLocation = () => {
    fetch(`${API}/location`)
      .then(r => r.json())
      .then(d => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchLocation();
    const interval = setInterval(fetchLocation, 5000);
    return () => clearInterval(interval);
  }, []);

  // Leaflet map setup
  useEffect(() => {
    if (!data || !mapContainerRef.current) return;
    const { location: loc, routes } = data;

    if (window.L && !leafletMapRef.current) {
      const map = window.L.map(mapContainerRef.current).setView([loc.lat, loc.lng], 13);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      // Add route stop markers
      routes.forEach(stop => {
        const icon = window.L.divIcon({
          className: 'custom-stop-icon',
          html: `<div style="background:${stop.active ? '#ff5c00' : '#1e1e1e'}; color:white; border:2px solid ${stop.active ? '#00e676' : '#555'}; border-radius:50%; width:28px; height:28px; display:flex; align-items:center; justify-content:center; font-size:14px; box-shadow:0 0 10px rgba(0,0,0,0.5)">${stop.active ? '🚚' : '📍'}</div>`
        });
        window.L.marker([stop.lat, stop.lng], { icon })
          .addTo(map)
          .bindPopup(`<b>${stop.name}</b><br/>Time: ${stop.time}<br/>Footfall: ${stop.expectedFootfall}`);
      });

      // Add main food truck marker
      const truckIcon = window.L.divIcon({
        className: 'truck-marker',
        html: `<div style="background:#ff5c00; color:white; padding:6px 12px; border-radius:20px; font-weight:bold; font-size:13px; border:2px solid white; box-shadow:0 4px 15px rgba(255,92,0,0.6); display:flex; align-items:center; gap:6px;">🚚 REFUEL HUB</div>`
      });
      markerRef.current = window.L.marker([loc.lat, loc.lng], { icon: truckIcon }).addTo(map);

      leafletMapRef.current = map;
    } else if (leafletMapRef.current && markerRef.current) {
      markerRef.current.setLatLng([loc.lat, loc.lng]);
      leafletMapRef.current.panTo([loc.lat, loc.lng]);
    }
  }, [data]);

  const simulateNextStop = async () => {
    await fetch(`${API}/location/simulate`, { method: 'POST' });
    fetchLocation();
  };

  const updateStatus = async (status) => {
    await fetch(`${API}/location`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    fetchLocation();
  };

  if (loading) {
    return <div style={{ padding: '40px', color: 'var(--text-dim)' }}>Loading Live GPS Tracker...</div>;
  }

  const loc = data?.location || {};
  const routes = data?.routes || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">LIVE GPS <span>LOCATION & ROUTE</span></h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            Real-Time Food Truck Position & Weather-Aware Route Dispatch
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-primary" onClick={simulateNextStop} title="Simulate GPS movement to next stop">
            ⚡ Move GPS to Next Stop
          </button>
          <button className="btn btn-ghost" onClick={() => onNavigate && onNavigate('chat')} title="Open vendor live chat">
            💬 Live Crew Chat
          </button>
        </div>
      </div>

      {/* Weather & Cold Chain Alert Banner */}
      <div style={{
        background: loc.isRainWarning
          ? 'linear-gradient(135deg, rgba(255,23,68,0.2) 0%, rgba(30,30,30,0.9) 100%)'
          : 'linear-gradient(135deg, rgba(0,230,118,0.1) 0%, rgba(255,92,0,0.1) 100%)',
        border: `1px solid ${loc.isRainWarning ? 'var(--red)' : 'var(--orange)'}`,
        borderRadius: 'var(--radius)',
        padding: '16px 20px',
        marginBottom: '24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ fontSize: '2rem' }}>{loc.isRainWarning ? '🌧️' : '☀️'}</span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text)' }}>
              WEATHER & ROUTE CONDITION: <span style={{ color: 'var(--orange)' }}>{loc.weatherCondition}</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
              Temperature: {loc.temperature} | Active Route: {loc.activeStopName}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontFamily: 'Space Mono, monospace', fontSize: '0.68rem', color: 'var(--text-muted)' }}>COLD CHAIN FRIDGE</div>
            <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '1.2rem', color: 'var(--green)' }}>
              ❄️ {loc.coldChainTemp} ({loc.coldChainStatus})
            </div>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => onNavigate && onNavigate('orders')}
            title="Click to place pre-order"
          >
            📋 Pre-Order for Stop
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '20px', alignItems: 'start' }}>
        {/* Map Container */}
        <div className="section-card" style={{ padding: '0', overflow: 'hidden', height: '520px', position: 'relative' }}>
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%', borderRadius: 'var(--radius)' }} />
          
          {/* Map Overlay Badge */}
          <div style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'rgba(20,20,20,0.85)',
            backdropFilter: 'blur(8px)',
            border: '1px solid var(--border)',
            padding: '12px 16px',
            borderRadius: 'var(--radius-sm)',
            zIndex: 1000,
            fontFamily: 'Space Mono, monospace',
            fontSize: '0.75rem'
          }}>
            <div style={{ color: 'var(--orange)', fontWeight: 'bold', marginBottom: '4px' }}>📍 CURRENT COORDINATES</div>
            <div>LAT: {loc.lat?.toFixed(4)} N</div>
            <div>LNG: {loc.lng?.toFixed(4)} E</div>
            <div style={{ color: 'var(--green)', marginTop: '4px' }}>STATUS: {loc.status} ({loc.speed})</div>
          </div>
        </div>

        {/* Route Schedule & Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Truck Status Controls */}
          <div className="section-card">
            <div className="section-card-title" style={{ marginBottom: '12px' }}>DRIVER STATUS CONTROL</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {['Serving', 'In Transit', 'Parked', 'Offline'].map(st => (
                <button
                  key={st}
                  onClick={() => updateStatus(st)}
                  className={`btn btn-sm ${loc.status === st ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ justifyContent: 'center' }}
                >
                  {st === 'Serving' ? '🟢 Serving' : st === 'In Transit' ? '🚚 In Transit' : st === 'Parked' ? '🅿️ Parked' : '🔴 Offline'}
                </button>
              ))}
            </div>
          </div>

          {/* Athletic Hubs & Stops List */}
          <div className="section-card">
            <div className="section-card-header">
              <div className="section-card-title">BENGALURU ATHLETIC HUBS</div>
              <span className="badge badge-orange">{routes.length} STOPS</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '310px', overflowY: 'auto' }}>
              {routes.map(stop => (
                <div
                  key={stop.id}
                  onClick={async () => {
                    await fetch(`${API}/location`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        activeStopId: stop.id,
                        activeStopName: stop.name,
                        lat: stop.lat,
                        lng: stop.lng,
                        status: 'Serving'
                      })
                    });
                    fetchLocation();
                  }}
                  style={{
                    padding: '12px',
                    borderRadius: 'var(--radius-sm)',
                    background: stop.active ? 'var(--orange-glow)' : 'var(--surface2)',
                    border: `1px solid ${stop.active ? 'var(--orange)' : 'var(--border)'}`,
                    cursor: 'pointer',
                    transition: 'all 0.18s'
                  }}
                  className="interactive-card"
                  title="Click to set truck location to this stop"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.88rem', color: stop.active ? 'var(--orange)' : 'var(--text)' }}>
                      {stop.active ? '🚚 ' : '📍 '} {stop.name}
                    </span>
                    {stop.active && <span className="badge badge-green">LIVE HERE</span>}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
                    ⏰ {stop.time}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    👥 Expected: {stop.expectedFootfall}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
