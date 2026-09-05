import React, { useState, useEffect, useRef } from 'react';

const API = 'http://localhost:5000/api';

export default function VendorChat() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [senderName, setSenderName] = useState('Deepak (Run Club)');
  const [senderRole, setSenderRole] = useState('customer');
  const chatBottomRef = useRef(null);

  const fetchMessages = () => {
    fetch(`${API}/chat`)
      .then(r => r.json())
      .then(setMessages)
      .catch(() => {});
  };

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    await fetch(`${API}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: senderRole,
        name: senderName,
        text: text.trim()
      })
    });

    setText('');
    fetchMessages();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">CREW & RUNNER <span>LIVE CHAT</span></h1>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            Real-Time WebSocket Channel for Pre-Orders & Community Inquiries
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            className={`btn btn-sm ${senderRole === 'customer' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => { setSenderRole('customer'); setSenderName('Deepak (Run Club Captain)'); }}
          >
            🏃 As Runner / Captain
          </button>
          <button
            className={`btn btn-sm ${senderRole === 'vendor' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => { setSenderRole('vendor'); setSenderName('RefuelHub Truck Crew'); }}
          >
            🚚 As Food Truck Crew
          </button>
        </div>
      </div>

      <div className="section-card" style={{ padding: '0', display: 'flex', flexDirection: 'column', height: '560px' }}>
        {/* Chat Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span className="status-dot" />
            <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>Live Channel: Cubbon Park & Kanteerava Route</span>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontFamily: 'Space Mono, monospace' }}>
            Messaging as: <strong style={{ color: 'var(--orange)' }}>{senderName}</strong> ({senderRole.toUpperCase()})
          </span>
        </div>

        {/* Chat Messages Body */}
        <div style={{
          flex: 1,
          padding: '20px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          background: 'var(--bg)'
        }}>
          {messages.map((m) => {
            const isVendor = m.sender === 'vendor';
            return (
              <div
                key={m.id}
                style={{
                  alignSelf: isVendor ? 'flex-end' : 'flex-start',
                  maxWidth: '70%'
                }}
              >
                <div style={{
                  fontSize: '0.7rem',
                  color: 'var(--text-muted)',
                  fontFamily: 'Space Mono, monospace',
                  marginBottom: '2px',
                  textAlign: isVendor ? 'right' : 'left'
                }}>
                  {m.name} • {m.time}
                </div>
                <div style={{
                  background: isVendor ? 'var(--orange)' : 'var(--surface2)',
                  color: isVendor ? '#fff' : 'var(--text)',
                  padding: '12px 16px',
                  borderRadius: isVendor ? '16px 16px 2px 16px' : '16px 16px 16px 2px',
                  border: isVendor ? 'none' : '1px solid var(--border)',
                  fontSize: '0.88rem',
                  lineHeight: '1.4',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                }}>
                  {m.text}
                </div>
              </div>
            );
          })}
          <div ref={chatBottomRef} />
        </div>

        {/* Chat Input Bar */}
        <form onSubmit={sendMessage} style={{
          padding: '16px',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface)',
          display: 'flex',
          gap: '10px'
        }}>
          <input
            placeholder={`Type message as ${senderName}...`}
            value={text}
            onChange={e => setText(e.target.value)}
            style={{ flex: 1 }}
          />
          <button type="submit" className="btn btn-primary">
            Send ✉️
          </button>
        </form>
      </div>
    </div>
  );
}
