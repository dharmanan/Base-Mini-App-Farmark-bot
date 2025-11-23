import React, { useEffect, useState } from 'react';
import { createConfig, http, WagmiProvider, useAccount, useConnect, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { baseSepolia } from 'wagmi/chains';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { farcasterFrame } from '@farcaster/frame-wagmi-connector';
import { parseEther } from 'viem';
import { sdk } from '@farcaster/frame-sdk';

// Wagmi config
const config = createConfig({
  chains: [baseSepolia],
  transports: {
    [baseSepolia.id]: http(),
  },
  connectors: [farcasterFrame()],
});

const queryClient = new QueryClient();

const CONTRACT_ADDRESS = '0xcb7F175423B249024f6E87D641176b4b03458061';
const MINT_PRICE = '0.0001';

const PRO_NFT_ABI = [
  {
    "inputs": [{"internalType": "uint256", "name": "fid", "type": "uint256"}],
    "name": "mintProAccess",
    "outputs": [],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "mintPrice",
    "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
    "stateMutability": "view",
    "type": "function"
  }
];

function MintButton() {
  const [context, setContext] = useState(null);
  const [status, setStatus] = useState('');
  const [txHash, setTxHash] = useState(null);
  
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  useEffect(() => {
    sdk.context.then(ctx => {
      setContext(ctx);
      console.log('Farcaster context:', ctx);
    });
    sdk.actions.ready();
  }, []);

  useEffect(() => {
    if (hash) {
      setTxHash(hash);
      setStatus(`Transaction sent: ${hash}`);
    }
  }, [hash]);

  useEffect(() => {
    if (isConfirming) {
      setStatus('Waiting for confirmation...');
    }
  }, [isConfirming]);

  useEffect(() => {
    if (isSuccess) {
      setStatus('🎉 Success! You are now a Pro member!');
      // Verify on backend
      if (context && hash) {
        fetch('/api/nft/verify-mint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            txHash: hash,
            fid: context.user.fid
          })
        }).then(r => r.json()).then(data => {
          console.log('Backend verification:', data);
          setTimeout(() => window.location.href = '/', 3000);
        });
      }
    }
  }, [isSuccess, context, hash]);

  useEffect(() => {
    if (error) {
      setStatus(`❌ Error: ${error.message}`);
    }
  }, [error]);

  const handleMint = async () => {
    if (!context) {
      setStatus('Loading Farcaster context...');
      return;
    }

    if (!isConnected) {
      // Auto-connect with Farcaster connector
      const farcasterConnector = connectors.find(c => c.id === 'farcasterFrame');
      if (farcasterConnector) {
        connect({ connector: farcasterConnector });
      }
      return;
    }

    setStatus('Preparing transaction...');
    
    try {
      await writeContract({
        address: CONTRACT_ADDRESS,
        abi: PRO_NFT_ABI,
        functionName: 'mintProAccess',
        args: [BigInt(context.user.fid)],
        value: parseEther(MINT_PRICE),
      });
    } catch (err) {
      console.error('Mint error:', err);
      setStatus(`❌ ${err.message}`);
    }
  };

  return (
    <div style={{ textAlign: 'center', padding: '20px' }}>
      <h1>📚 Get Pro Membership</h1>
      
      <div style={{ margin: '30px auto', maxWidth: '300px' }}>
        <img 
          src="/api/nft-image/0" 
          alt="Pro NFT"
          style={{ width: '200px', height: '200px', borderRadius: '15px', border: '3px solid #667eea' }}
        />
      </div>

      <div style={{ fontSize: '2em', margin: '20px 0', color: '#667eea' }}>
        {MINT_PRICE} ETH
      </div>

      {isConnected && (
        <div style={{ margin: '20px 0', fontSize: '0.9em', opacity: 0.8 }}>
          Connected: {address?.slice(0, 6)}...{address?.slice(-4)}
        </div>
      )}

      <button
        onClick={handleMint}
        disabled={isPending || isConfirming}
        style={{
          padding: '15px 40px',
          fontSize: '1.2em',
          background: isPending || isConfirming ? '#ccc' : '#667eea',
          color: 'white',
          border: 'none',
          borderRadius: '10px',
          cursor: isPending || isConfirming ? 'not-allowed' : 'pointer',
          fontWeight: 'bold'
        }}
      >
        {isPending ? 'Approving...' : isConfirming ? 'Confirming...' : 'Mint Pro NFT'}
      </button>

      {status && (
        <div style={{
          marginTop: '20px',
          padding: '15px',
          background: isSuccess ? '#d4edda' : error ? '#f8d7da' : '#d1ecf1',
          borderRadius: '10px',
          fontSize: '0.95em'
        }}>
          {status}
        </div>
      )}

      {txHash && (
        <div style={{ marginTop: '10px', fontSize: '0.85em' }}>
          <a 
            href={`https://sepolia.basescan.org/tx/${txHash}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#667eea' }}
          >
            View on BaseScan →
          </a>
        </div>
      )}

      <div style={{ marginTop: '40px', fontSize: '0.9em', opacity: 0.7 }}>
        <strong>Features:</strong>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          <li>🤖 AI-powered summaries</li>
          <li>🔍 Advanced search</li>
          <li>📊 Analytics</li>
          <li>💾 Export bookmarks</li>
        </ul>
      </div>
    </div>
  );
}

export default function ProMint() {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <MintButton />
      </QueryClientProvider>
    </WagmiProvider>
  );
}
