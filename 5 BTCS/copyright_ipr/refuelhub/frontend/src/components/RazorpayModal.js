import React, { useState } from 'react';

const API = 'http://localhost:5000/api';

export default function RazorpayModal({ isOpen, onClose, amount, orderDetails, onPaymentSuccess }) {
  const [processing, setProcessing] = useState(false);
  const [upiApp, setUpiApp] = useState('GPay');
  const [txnSuccess, setTxnSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSimulatePayment = async () => {
    setProcessing(true);

    try {
      // Step 1: Create Razorpay Order
      const res1 = await fetch(`${API}/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount || 199,
          customerName: orderDetails?.customerName || 'Runner',
          phone: orderDetails?.phone || '9876543210'
        })
      });
      const orderData = await res1.json();

      // Step 2: Simulate Payment Gateway verification
      setTimeout(async () => {
        const res2 = await fetch(`${API}/payments/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpayOrderId: orderData.razorpayOrderId,
            paymentMethod: `Razorpay UPI (${upiApp})`
          })
        });
        const verifyData = await res2.json();

        setProcessing(false);
        setTxnSuccess(true);

        setTimeout(() => {
          onPaymentSuccess({
            paymentMethod: `Razorpay UPI (${upiApp})`,
            paymentTxnId: verifyData.transactionId,
            paymentStatus: 'paid'
          });
          onClose();
        }, 1400);
      }, 1200);
    } catch (err) {
      setProcessing(false);
      alert('Payment simulation failed: ' + err.message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: '420px', background: '#0d1117', border: '1px solid #30363d' }}>
        {/* Razorpay Gateway Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: '14px',
          borderBottom: '1px solid #21262d',
          marginBottom: '16px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.4rem' }}>💳</span>
            <div>
              <div style={{ fontWeight: 'bold', fontSize: '1rem', color: '#58a6ff' }}>Razorpay Checkout</div>
              <div style={{ fontSize: '0.72rem', color: '#8b949e' }}>RefuelHub Mobile Food Truck</div>
            </div>
          </div>
          <span className="badge badge-green">UPI LIVE GATEWAY</span>
        </div>

        {txnSuccess ? (
          <div style={{ textAlign: 'center', padding: '24px 12px' }}>
            <div style={{ fontSize: '3rem', marginBottom: '8px' }}>✅</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--green)' }}>Payment Successful!</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '4px', fontFamily: 'Space Mono, monospace' }}>
              Transaction Verified via Razorpay UPI
            </div>
          </div>
        ) : (
          <div>
            {/* Amount Banner */}
            <div style={{
              background: '#161b22',
              border: '1px solid #30363d',
              borderRadius: 'var(--radius-sm)',
              padding: '16px',
              textAlign: 'center',
              marginBottom: '20px'
            }}>
              <div style={{ fontSize: '0.75rem', color: '#8b949e', textTransform: 'uppercase', fontFamily: 'Space Mono, monospace' }}>
                Total Amount Payable
              </div>
              <div style={{ fontFamily: 'Bebas Neue, sans-serif', fontSize: '2.4rem', color: 'var(--green)' }}>
                ₹{amount}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#8b949e' }}>
                Customer: <strong>{orderDetails?.customerName || 'Runner'}</strong>
              </div>
            </div>

            {/* UPI QR Code Display */}
            <div style={{
              background: '#ffffff',
              padding: '16px',
              borderRadius: 'var(--radius-sm)',
              textAlign: 'center',
              marginBottom: '20px'
            }}>
              <div style={{
                width: '140px', height: '140px',
                margin: '0 auto 8px',
                border: '4px solid #000',
                display: 'grid',
                gridTemplateColumns: 'repeat(5, 1fr)',
                gap: '3px',
                padding: '8px',
                background: '#fff'
              }}>
                {[...Array(25)].map((_, i) => (
                  <div key={i} style={{ background: (i % 2 === 0 || i % 3 === 0) ? '#000' : '#fff', borderRadius: '2px' }} />
                ))}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#000', fontFamily: 'Space Mono, monospace', fontWeight: 'bold' }}>
                Scan QR Code with Google Pay / PhonePe / Paytm
              </div>
            </div>

            {/* Select UPI App */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '8px', fontFamily: 'Space Mono, monospace' }}>
                OR SELECT UPI APP TO PAY:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {['GPay', 'PhonePe', 'Paytm'].map(app => (
                  <button
                    key={app}
                    type="button"
                    onClick={() => setUpiApp(app)}
                    style={{
                      padding: '8px',
                      borderRadius: 'var(--radius-sm)',
                      border: upiApp === app ? '2px solid var(--orange)' : '1px solid #30363d',
                      background: upiApp === app ? 'var(--orange-glow)' : '#161b22',
                      color: upiApp === app ? 'var(--orange)' : '#c9d1d9',
                      fontSize: '0.8rem',
                      fontWeight: 'bold',
                      cursor: 'pointer'
                    }}
                  >
                    📱 {app}
                  </button>
                ))}
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={onClose} disabled={processing}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={handleSimulatePayment}
                disabled={processing}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                {processing ? 'Verifying with Razorpay...' : `Pay ₹${amount} via ${upiApp}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
