import { sdk } from '@farcaster/frame-sdk';
import { useEffect } from 'react';
import { 
  useAccount, 
  useConnect, 
  useWriteContract,
  useWaitForTransactionReceipt 
} from 'wagmi';
import { parseEther } from 'viem';

const CONTRACT_ADDRESS = '0xcb7F175423B249024f6E87D641176b4b03458061' as const;
const MINT_PRICE = '0.0001';

const ABI = [
  {
    inputs: [{ internalType: 'uint256', name: 'fid', type: 'uint256' }],
    name: 'mintProAccess',
    outputs: [],
    stateMutability: 'payable',
    type: 'function'
  }
] as const;

export default function ProMintWagmi() {
  const { isConnected, address } = useAccount();
  const { connect, connectors } = useConnect();
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    sdk.actions.ready();
  }, []);

  // Auto-connect on load
  useEffect(() => {
    if (!isConnected && connectors[0]) {
      connect({ connector: connectors[0] });
    }
  }, [isConnected, connectors, connect]);

  const handleMint = async () => {
    try {
      const ctx = await sdk.context;
      if (!ctx?.user?.fid) {
        alert('Farcaster context not available');
        return;
      }

      writeContract({
        address: CONTRACT_ADDRESS,
        abi: ABI,
        functionName: 'mintProAccess',
        args: [BigInt(ctx.user.fid)],
        value: parseEther(MINT_PRICE),
      });
    } catch (err) {
      console.error('Mint error:', err);
    }
  };

  // Verify on backend after success
  useEffect(() => {
    if (isSuccess && hash) {
      const verifyMint = async () => {
        const ctx = await sdk.context;
        const res = await fetch('/api/nft/verify-mint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ txHash: hash, fid: ctx.user.fid })
        });
        if (res.ok) {
          alert('✅ Pro membership activated!');
        }
      };
      verifyMint();
    }
  }, [isSuccess, hash]);

  return (
    <div style={{ padding: '40px', maxWidth: '500px', margin: '0 auto', textAlign: 'center' }}>
      <h1 style={{ fontSize: '2.5em', marginBottom: '20px' }}>🚀 Pro NFT</h1>
      
      <div style={{ 
        background: 'rgba(255,255,255,0.1)', 
        padding: '20px', 
        borderRadius: '12px',
        marginBottom: '30px'
      }}>
        <p style={{ marginBottom: '10px' }}>
          Contract: {CONTRACT_ADDRESS.slice(0, 6)}...{CONTRACT_ADDRESS.slice(-4)}
        </p>
        <p style={{ marginBottom: '10px' }}>Network: Base Mainnet</p>
        <p style={{ marginBottom: '10px' }}>Price: {MINT_PRICE} ETH</p>
        {isConnected && address && (
          <p style={{ marginTop: '15px', fontSize: '0.9em', opacity: 0.8 }}>
            Connected: {address.slice(0, 6)}...{address.slice(-4)}
          </p>
        )}
      </div>

      {!isConnected ? (
        <button 
          onClick={() => connect({ connector: connectors[0] })}
          style={{
            background: 'white',
            color: '#667eea',
            padding: '15px 40px',
            fontSize: '18px',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: 'bold',
            width: '100%',
            marginBottom: '20px'
          }}
        >
          Connect Wallet
        </button>
      ) : (
        <button 
          onClick={handleMint}
          disabled={isPending || isConfirming}
          style={{
            background: (isPending || isConfirming) ? '#999' : 'white',
            color: '#667eea',
            padding: '15px 40px',
            fontSize: '18px',
            border: 'none',
            borderRadius: '8px',
            cursor: (isPending || isConfirming) ? 'not-allowed' : 'pointer',
            fontWeight: 'bold',
            width: '100%',
            marginBottom: '20px'
          }}
        >
          {isPending ? 'Preparing...' : isConfirming ? 'Confirming...' : 'Mint Pro NFT'}
        </button>
      )}

      {hash && (
        <div style={{
          background: 'rgba(255,255,255,0.1)',
          padding: '15px',
          borderRadius: '8px',
          fontSize: '0.9em',
          wordBreak: 'break-all',
          marginBottom: '15px'
        }}>
          {isConfirming && '⏳ Waiting for confirmation...'}
          {isSuccess && '✅ Mint successful!'}
          <br />
          <a 
            href={`https://sepolia.basescan.org/tx/${hash}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'white', textDecoration: 'underline' }}
          >
            View on BaseScan →
          </a>
        </div>
      )}

      {error && (
        <div style={{
          background: 'rgba(255,0,0,0.2)',
          padding: '15px',
          borderRadius: '8px',
          fontSize: '0.9em',
          color: '#ffcccc'
        }}>
          ❌ Error: {error.message}
        </div>
      )}
    </div>
  );
}
