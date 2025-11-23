const { ethers } = require('ethers');
const { PRO_NFT_ABI } = require('./nft-abi');

// Environment variables
const CONTRACT_ADDRESS = process.env.PRO_NFT_CONTRACT_ADDRESS;
// Default to Base Mainnet for production
const RPC_URL = process.env.BASE_MAINNET_RPC_URL || 'https://mainnet.base.org';

// Only initialize if contract address is set
let provider = null;
let nftContract = null;

if (CONTRACT_ADDRESS) {
  provider = new ethers.JsonRpcProvider(RPC_URL);
  nftContract = new ethers.Contract(CONTRACT_ADDRESS, PRO_NFT_ABI, provider);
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
    const balance = await nftContract.balanceOf(walletAddress);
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
    const balance = await nftContract.balanceOf(walletAddress);
    if (balance === 0n) return null;
    
    // Get the first token owned by this address
    // Note: This is simplified - in production you'd need to iterate or use tokenOfOwnerByIndex
    // For now, we'll check recent mint events
    const filter = nftContract.filters.ProAccessMinted(walletAddress);
    const events = await nftContract.queryFilter(filter, -10000); // Last ~10k blocks
    
    if (events.length === 0) return null;
    
    const latestEvent = events[events.length - 1];
    return Number(latestEvent.args.fid);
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
    return '0.0001'; // Default fallback
  }
  try {
    const price = await nftContract.mintPrice();
    return ethers.formatEther(price);
  } catch (error) {
    console.error('Error getting mint price:', error);
    return '0.0001'; // Default fallback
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
    const receipt = await provider.getTransactionReceipt(txHash);
    
    if (!receipt || receipt.status !== 1) {
      return { success: false };
    }
    
    // Parse the ProAccessMinted event from logs
    const iface = new ethers.Interface(PRO_NFT_ABI);
    const mintEvent = receipt.logs
      .map(log => {
        try {
          return iface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find(event => event && event.name === 'ProAccessMinted');
    
    if (!mintEvent) {
      // Fallback: If we can't parse the event (maybe different ABI or proxy), 
      // but the transaction was successful and to our contract, we might assume success 
      // IF we can verify the user's balance increased.
      // But for now, let's just return false to be safe.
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
 * Check if a specific FID has minted a Pro NFT by querying logs
 * @param {number} fid - The Farcaster ID
 * @returns {Promise<{isPro: boolean, tokenId?: number, txHash?: string, minter?: string}>}
 */
async function checkProStatusOnChain(fid) {
  if (!nftContract) {
    console.warn('NFT contract not initialized');
    return { isPro: false };
  }
  try {
    // Filter for ProAccessMinted(null, fid)
    // fid is the 2nd indexed argument
    const filter = nftContract.filters.ProAccessMinted(null, fid);
    
    // Query all logs. If this fails due to RPC limits, we might need to paginate or limit range.
    // For now, assuming the contract is relatively new and low volume, this should work.
    const events = await nftContract.queryFilter(filter);
    
    if (events.length === 0) {
      return { isPro: false };
    }
    
    // Found at least one mint event
    const latestEvent = events[events.length - 1];
    
    return {
      isPro: true,
      tokenId: Number(latestEvent.args.tokenId),
      txHash: latestEvent.transactionHash,
      minter: latestEvent.args.minter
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
