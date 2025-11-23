import React from 'react';

export default function TestProMint() {
  return (
    <div style={{ padding: '40px', textAlign: 'center', maxWidth: '500px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '2.5em', marginBottom: '20px' }}>🚀 Pro NFT</h1>
      <p style={{ fontSize: '1.2em', opacity: 0.9, marginBottom: '30px' }}>
        React + Vite is working!
      </p>
      <div style={{ 
        background: 'rgba(255,255,255,0.1)', 
        padding: '20px', 
        borderRadius: '12px',
        marginBottom: '20px'
      }}>
        <p>Contract: 0xcb7F...8061</p>
        <p>Network: Base Sepolia</p>
        <p>Price: 0.0001 ETH</p>
      </div>
      <button style={{
        background: 'white',
        color: '#667eea',
        padding: '15px 40px',
        fontSize: '18px',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        fontWeight: 'bold'
      }}>
        Connect Wallet (Coming Soon)
      </button>
    </div>
  );
}
