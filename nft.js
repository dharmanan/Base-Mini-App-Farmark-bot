const { ethers } = require('ethers');
const { PRO_NFT_ABI } = require('./nft-abi');

// Environment variables
const CONTRACT_ADDRESS = process.env.PRO_NFT_CONTRACT_ADDRESS;
// Default to Base Mainnet for production
const RPC_URL = process.env.BASE_MAINNET_RPC_URL || 'https://mainnet.base.org';
const BASE_NETWORK = { chainId: 8453, name: 'base' };
const RPC_URLS = [...new Set([
  RPC_URL,
  'https://base-rpc.publicnode.com',
  'https://base.meowrpc.com',
  'https://1rpc.io/base'
].filter(Boolean))];

// Only initialize if contract address is set
let provider = null;
let nftContract = null;
let rpcClients = [];
let latestTokenIdCache = null;
let latestTokenIdCacheAt = 0;

const TOKEN_ID_CACHE_TTL_MS = 5 * 60 * 1000;

if (CONTRACT_ADDRESS) {
  rpcClients = RPC_URLS.map((url) => {
    const rpcProvider = new ethers.JsonRpcProvider(url, BASE_NETWORK, { staticNetwork: true });

    return {
      url,
      provider: rpcProvider,
      contract: new ethers.Contract(CONTRACT_ADDRESS, PRO_NFT_ABI, rpcProvider)
    };
  });

  provider = rpcClients[0].provider;
  nftContract = rpcClients[0].contract;
}

function isMissingTokenError(error) {
  if (!error) {
    return false;
  }

  const message = [
    error.shortMessage,
    error.reason,
    error.info?.error?.message,
    error.message
  ].filter(Boolean).join(' ');

  return error.code === 'CALL_EXCEPTION' && (
    message.includes('missing revert data') ||
    message.includes('execution reverted') ||
    message.includes('ERC721NonexistentToken') ||
    message.includes('invalid token ID')
  );
}

function isRetryableRpcError(error) {
  if (!error) {
    return false;
  }

  const message = [
    error.shortMessage,
    error.reason,
    error.info?.responseBody,
    error.info?.error?.message,
    error.message
  ].filter(Boolean).join(' ');

  return error.code === 'NETWORK_ERROR' ||
    error.code === 'SERVER_ERROR' ||
    error.code === 'TIMEOUT' ||
    message.includes('504') ||
    message.includes('Gateway Timeout') ||
    message.includes('over rate limit') ||
    message.includes('could not coalesce error');
}

async function withProviderFallback(operation) {
  let lastError = null;

  for (const client of rpcClients) {
    try {
      return await operation(client.provider, client.contract, client.url);
    } catch (error) {
      lastError = error;

      if (!isRetryableRpcError(error)) {
        throw error;
      }

      console.warn(`RPC read failed on ${client.url}: ${error.shortMessage || error.message}`);
    }
  }

  throw lastError;
}

function setLatestTokenIdCache(tokenId) {
  latestTokenIdCache = tokenId;
  latestTokenIdCacheAt = Date.now();
}

async function tokenExists(tokenId) {
  try {
    await withProviderFallback((activeProvider, activeContract) => {
      return activeContract.ownerOf(tokenId);
    });

    return true;
  } catch (error) {
    if (isMissingTokenError(error)) {
      return false;
    }

    throw error;
  }
}

async function getLatestMintedTokenId() {
  if (!nftContract) {
    console.warn('NFT contract not initialized');
    return null;
  }

  if (latestTokenIdCacheAt && (Date.now() - latestTokenIdCacheAt) < TOKEN_ID_CACHE_TTL_MS) {
    return latestTokenIdCache;
  }

  const hasAnyTokens = await tokenExists(0n);

  if (!hasAnyTokens) {
    setLatestTokenIdCache(null);
    return null;
  }

  let low = 0n;
  let high = 1n;

  while (await tokenExists(high)) {
    low = high;
    high *= 2n;
  }

  while (low + 1n < high) {
    const mid = (low + high) / 2n;

    if (await tokenExists(mid)) {
      low = mid;
    } else {
      high = mid;
    }
  }

  setLatestTokenIdCache(low);
  return low;
}

async function findTokenByFid(fid) {
  const fidNumber = Number(fid);

  if (!Number.isInteger(fidNumber) || fidNumber < 0) {
    return null;
  }

  const latestTokenId = await getLatestMintedTokenId();

  if (latestTokenId === null) {
    return null;
  }

  const targetFid = BigInt(fidNumber);

  for (let tokenId = latestTokenId; tokenId >= 0n; tokenId -= 1n) {
    const tokenFid = await withProviderFallback((activeProvider, activeContract) => {
      return activeContract.tokenToFid(tokenId);
    });

    if (tokenFid === targetFid) {
      const owner = await withProviderFallback((activeProvider, activeContract) => {
        return activeContract.ownerOf(tokenId);
      });

      return {
        tokenId: Number(tokenId),
        fid: fidNumber,
        owner
      };
    }
  }

  return null;
}

async function findTokenByWallet(walletAddress) {
  const latestTokenId = await getLatestMintedTokenId();

  if (latestTokenId === null) {
    return null;
  }

  const normalizedAddress = walletAddress.toLowerCase();

  for (let tokenId = latestTokenId; tokenId >= 0n; tokenId -= 1n) {
    const owner = await withProviderFallback((activeProvider, activeContract) => {
      return activeContract.ownerOf(tokenId);
    });

    if (owner.toLowerCase() === normalizedAddress) {
      const fid = await withProviderFallback((activeProvider, activeContract) => {
        return activeContract.tokenToFid(tokenId);
      });

      return {
        tokenId: Number(tokenId),
        fid: Number(fid),
        owner
      };
    }
  }

  return null;
}

/**
 * Check if a wallet address owns a Pro NFT
 * @param {string} walletAddress - The wallet address to check
 * @returns {Promise<boolean>}
 */
async function hasProNFT(walletAddress) {
  if (!nftContract) {
    console.warn('NFT contract not initialized');
    return false;
  }

  try {
    const balance = await withProviderFallback((activeProvider, activeContract) => {
      return activeContract.balanceOf(walletAddress);
    });

    return balance > 0n;
  } catch (error) {
    console.error('Error checking NFT ownership:', error);
    return false;
  }
}

/**
 * Get the FID associated with a wallet's Pro NFT
 * @param {string} walletAddress - The wallet address
 * @returns {Promise<number|null>}
 */
async function getFidFromWallet(walletAddress) {
  if (!nftContract) {
    console.warn('NFT contract not initialized');
    return null;
  }

  try {
    const balance = await withProviderFallback((activeProvider, activeContract) => {
      return activeContract.balanceOf(walletAddress);
    });

    if (balance === 0n) {
      return null;
    }

    const token = await findTokenByWallet(walletAddress);
    return token ? token.fid : null;
  } catch (error) {
    console.error('Error getting FID from wallet:', error);
    return null;
  }
}

/**
 * Get current mint price in ETH
 * @returns {Promise<string>} Price in ETH (e.g., "0.0001")
 */
async function getMintPrice() {
  if (!nftContract) {
    console.warn('NFT contract not initialized');
    return '0.0001';
  }

  try {
    const price = await withProviderFallback((activeProvider, activeContract) => {
      return activeContract.mintPrice();
    });

    return ethers.formatEther(price);
  } catch (error) {
    console.error('Error getting mint price:', error);
    return '0.0001';
  }
}

/**
 * Verify a mint transaction was successful
 * @param {string} txHash - Transaction hash
 * @returns {Promise<{success: boolean, fid?: number, tokenId?: number}>}
 */
async function verifyMintTransaction(txHash) {
  if (!provider) {
    console.warn('Provider not initialized');
    return { success: false };
  }

  try {
    const receipt = await withProviderFallback((activeProvider) => {
      return activeProvider.getTransactionReceipt(txHash);
    });

    if (!receipt || receipt.status !== 1) {
      return { success: false };
    }

    const iface = new ethers.Interface(PRO_NFT_ABI);
    const mintEvent = receipt.logs
      .map((log) => {
        try {
          return iface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((event) => event && event.name === 'ProAccessMinted');

    if (!mintEvent) {
      console.warn('Transaction successful but ProAccessMinted event not found');
      return { success: false };
    }

    return {
      success: true,
      fid: Number(mintEvent.args.fid),
      tokenId: Number(mintEvent.args.tokenId),
      minter: mintEvent.args.minter
    };
  } catch (error) {
    console.error('Error verifying transaction:', error);
    return { success: false };
  }
}

/**
 * Check if a specific FID has minted a Pro NFT by reading contract state
 * @param {number} fid - The Farcaster ID
 * @returns {Promise<{isPro: boolean, tokenId?: number, txHash?: string, minter?: string}>}
 */
async function checkProStatusOnChain(fid) {
  if (!nftContract) {
    console.warn('NFT contract not initialized');
    return { isPro: false };
  }

  try {
    const token = await findTokenByFid(fid);

    if (!token) {
      return { isPro: false };
    }

    return {
      isPro: true,
      tokenId: token.tokenId,
      txHash: null,
      minter: token.owner,
      source: 'tokenToFid'
    };
  } catch (error) {
    console.error(`Error checking on-chain status for FID ${fid}:`, error);
    return { isPro: false };
  }
}

module.exports = {
  hasProNFT,
  getFidFromWallet,
  getMintPrice,
  verifyMintTransaction,
  checkProStatusOnChain,
  nftContract,
  provider
};
