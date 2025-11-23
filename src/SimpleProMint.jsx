import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { sdk } from '@farcaster/frame-sdk';

const CONTRACT_ADDRESS = '0xcb7F175423B249024f6E87D641176b4b03458061';
const MINT_PRICE = '0.0001';

const ABI = [
  {
    "inputs": [{"internalType": "uint256", "name": "fid", "type": "uint256"}],
    "name": "mintProAccess",
    "outputs": [],
    "stateMutability": "payable",
    "type": "function"
  }
];

export default function SimpleProMint() {
  const [context, setContext] = useState(null);
  const [status, setStatus] = useState('');
  const [txHash, setTxHash] = useState('');
  const [isMinting, setIsMinting] = useState(false);

  useEffect(() => {
    const load = async () => {
      const ctx = await sdk.context;
      setContext(ctx);
      sdk.actions.ready();
    };
    load();
  }, []);

  const handleMint = async () => {
    if (!context?.user?.fid) {
      setStatus('❌ Farcaster context not loaded');
      return;
    }

    setIsMinting(true);
    setStatus('🔄 Preparing transaction...');

    try {
      // Get Ethereum provider from Farcaster
      const provider = await sdk.wallet.ethProvider;
      const ethersProvider = new ethers.BrowserProvider(provider);
      const signer = await ethersProvider.getSigner();
      
      // Create contract instance
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
      
      setStatus('🔄 Sending transaction...');
      
      // Send mint transaction
      const tx = await contract.mintProAccess(context.user.fid, {
        value: ethers.parseEther(MINT_PRICE)
      });
      
      setTxHash(tx.hash);
      setStatus(`⏳ Waiting for confirmation... TX: ${tx.hash.slice(0, 10)}...`);
      
      // Wait for confirmation
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        setStatus('✅ Mint successful!');
        
        // Verify on backend
        const res = await fetch('/api/nft/verify-mint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ txHash: tx.hash, fid: context.user.fid })
        });
        
        if (res.ok) {
          setStatus('✅ Pro membership activated!');
        }
      } else {
        setStatus('❌ Transaction failed');
      }
    } catch (error) {
      console.error('Mint error:', error);
      setStatus(`❌ Error: ${error.message || 'Transaction failed'}`);
    } finally {
      setIsMinting(false);
    }
  };

  return (
    <div style={{ padding: '40px', maxWidth: '500px', margin: '0 auto', textAlign: 'center' }}>
      <h1 style={{ fontSize: '2.5em', marginBottom: '20px' }}>🚀 Pro NFT</h1>
      
      <div style={{ 
        background: 'rgba(255,255,255,0.1)', 
        padding: '20px', 
        borderRadius: '12px',
        marginBottom: '30px'
      }}>
        <p style={{ marginBottom: '10px' }}>Contract: {CONTRACT_ADDRESS.slice(0, 6)}...{CONTRACT_ADDRESS.slice(-4)}</p>
        <p style={{ marginBottom: '10px' }}>Network: Base Sepolia</p>
        <p style={{ marginBottom: '10px' }}>Price: {MINT_PRICE} ETH</p>
        {context?.user?.fid && <p style={{ marginTop: '15px', fontSize: '0.9em', opacity: 0.8 }}>Your FID: {context.user.fid}</p>}
      </div>

      <button 
        onClick={handleMint}
        disabled={isMinting || !context}
        style={{
          background: isMinting ? '#999' : 'white',
          color: '#667eea',
          padding: '15px 40px',
          fontSize: '18px',
          border: 'none',
          borderRadius: '8px',
          cursor: isMinting ? 'not-allowed' : 'pointer',
          fontWeight: 'bold',
          width: '100%',
          marginBottom: '20px'
        }}
      >
        {isMinting ? 'Minting...' : 'Mint Pro NFT'}
      </button>

      {status && (
        <div style={{
          background: 'rgba(255,255,255,0.1)',
          padding: '15px',
          borderRadius: '8px',
          fontSize: '0.9em',
          wordBreak: 'break-all'
        }}>
          {status}
        </div>
      )}

      {txHash && (
        <a 
          href={`https://sepolia.basescan.org/tx/${txHash}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'block',
            marginTop: '15px',
            color: 'white',
            textDecoration: 'underline',
            fontSize: '0.9em'
          }}
        >
          View on BaseScan →
        </a>
      )}
    </div>
  );
}
