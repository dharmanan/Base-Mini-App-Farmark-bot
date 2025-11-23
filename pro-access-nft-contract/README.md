# Pro Access NFT Contract

This is the ERC721 smart contract for the Farcaster Assistant Pro membership system.

## ✅ Completed Steps

1. ✅ Project structure created
2. ✅ Dependencies installed
3. ✅ Smart contract written and compiled
4. ✅ Deploy script created

## 🔐 Before Deployment - Setup Required

### 1. Get Base Sepolia RPC URL

Choose one of these providers and create a free account:

**Option A: Alchemy (Recommended)**
- Go to [Alchemy](https://www.alchemy.com/)
- Create free account
- Create new app → Select "Base Sepolia"
- Copy your HTTP URL (looks like: `https://base-sepolia.g.alchemy.com/v2/YOUR_KEY`)

**Option B: Infura**
- Go to [Infura](https://www.infura.io/)
- Create free account
- Create new API key → Enable "Base Sepolia"
- Copy your endpoint URL

### 2. Get Test Wallet Private Key

⚠️ **IMPORTANT: Use a TEST wallet only! Never use your real wallet's private key!**

**Create a new MetaMask wallet specifically for testing:**
1. Open MetaMask
2. Click account icon → "Add account or hardware wallet"
3. Create a new account called "Base Sepolia Test"
4. Go to account details → "Show private key"
5. Copy the private key (without the `0x` prefix)

### 3. Get Test ETH

Get free Base Sepolia test ETH from these faucets:
- [Coinbase Base Faucet](https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet)
- [Alchemy Base Sepolia Faucet](https://www.alchemy.com/faucets/base-sepolia)

You'll need ~0.01 ETH for deployment + gas fees.

### 4. Get BaseScan API Key

- Go to [BaseScan](https://basescan.org/myapikey)
- Sign up for free account
- Create new API key
- Copy the key

### 5. Update .env File

Edit `.env` file and add your values:

```bash
BASE_SEPOLIA_RPC_URL="https://base-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY"
PRIVATE_KEY="your_private_key"
BASESCAN_API_KEY="your_basescan_api_key"
```

## 🚀 Deployment

Once you have all the values in `.env`:

```bash
# 1. Compile the contract (verify everything works)
npx hardhat compile

# 2. Deploy to Base Sepolia
npx hardhat run scripts/deploy.js --network baseSepolia
```

### Expected Output:

```
🚀 Starting deployment of ProAccessNFT...
📝 Deploying contract with account: 0x...
💰 Account balance: 0.01 ETH
💸 Deploying ProAccessNFT contract with price: 0.0001 ETH
✅ Contract successfully deployed to: 0x...
🔗 View on BaseScan: https://sepolia.basescan.org/address/0x...
⏳ Waiting for 5 block confirmations...
🔍 Verifying contract on Basescan...
✅ Contract verification successful.

📋 Summary:
Contract Address: 0x...
Mint Price: 0.0001 ETH
Owner: 0x...

💡 Add this to your backend .env:
PRO_NFT_CONTRACT_ADDRESS="0x..."
```

### After Deployment:

1. **Copy the contract address** from the output
2. **Add it to your backend** `.env` file:
   ```bash
   PRO_NFT_CONTRACT_ADDRESS="0x..."
   ```
3. **Verify on BaseScan**: Click the link in the output to see your contract

## 📝 Contract Details

- **Name:** Farcaster Assistant Pro
- **Symbol:** FAPRO
- **Standard:** ERC721
- **Network:** Base Sepolia (testnet)
- **Mint Price:** 0.0001 ETH (test price)

## 🔑 Key Functions

- `mintProAccess(uint256 fid)`: Mint a Pro NFT for a Farcaster user
- `setPrice(uint256 _newPrice)`: Update mint price (owner only)
- `withdraw()`: Withdraw contract balance (owner only)
- `tokenToFid(uint256 tokenId)`: Get the FID associated with a token

## 🧪 Local Testing (Optional)

You can test the contract locally before deploying:

```bash
npx hardhat test
```

## 🔗 Useful Links

- [Base Sepolia Explorer](https://sepolia.basescan.org/)
- [Alchemy Dashboard](https://dashboard.alchemy.com/)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)
- [Hardhat Documentation](https://hardhat.org/docs)
