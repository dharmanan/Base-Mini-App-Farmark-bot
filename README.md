# Farmark Bot - Farcaster Bookmark Assistant 🤖

Farmark is a comprehensive Farcaster bot and web application that allows users to save, organize, and manage their favorite casts. It features a "Pro" membership system built on the Base blockchain, unlocking advanced AI features and data export capabilities.

## 🌟 Features

### Free Features
- **Save Casts:** Reply to any cast with `@farmark save` (or similar keywords) to save it to your library.
- **Web Library:** View all your saved casts in a beautiful, responsive web interface.
- **Search & Filter:** Search through your saved casts by text or filter by tags.
- **Farcaster Frame:** Save casts directly via a Farcaster Frame interface.

### 👑 Pro Features (NFT Gated)
Users who mint the **Pro Access NFT** on Base Mainnet unlock:
- **AI Summaries:** Automatically generate concise summaries of saved casts using advanced LLMs (Groq/Llama 3, DeepSeek).
- **Translation:** Translate casts to Turkish (and potentially other languages) with a single click.
- **Data Export:** Export your entire bookmark library to JSON or CSV formats.
- **Priority Support:** (Planned)

## 🏗 Architecture

- **Backend:** Node.js with Express.js
- **Database:** PostgreSQL (via Vercel Postgres / NeonDB)
- **Blockchain:** Base Mainnet (ERC721 Smart Contract)
- **AI Integration:** Groq (Llama 3), DeepSeek, Google Gemini
- **Hosting:** Vercel
- **Farcaster Integration:** Neynar API, Alchemy Webhooks

## 📜 Smart Contract

The Pro Access membership is managed by an ERC721 smart contract deployed on **Base Mainnet**.

- **Contract Name:** `ProAccessNFT`
- **Address:** `0x08944d1bdA93dA6157784ca40A7F45DAe832Dc5b`
- **Network:** Base Mainnet (Chain ID: 8453)
- **Mint Price:** 0.0005 ETH

## 🛠 Setup & Installation

### Prerequisites
- Node.js (v18+)
- PostgreSQL Database
- Neynar API Key
- Wallet Private Key (for contract deployment only)

### 1. Clone the Repository
```bash
git clone https://github.com/yourusername/farmark-bot.git
cd farmark-bot
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables
Create a `.env` file in the root directory with the following variables:

```env
# Server
PORT=3000
ADMIN_KEY=your_admin_secret_key

# Database (Vercel Postgres)
POSTGRES_URL=postgres://...
POSTGRES_PRISMA_URL=postgres://...
POSTGRES_URL_NON_POOLING=postgres://...
POSTGRES_USER=...
POSTGRES_HOST=...
POSTGRES_PASSWORD=...
POSTGRES_DATABASE=...

# Farcaster / Neynar
NEYNAR_API_KEY=your_neynar_api_key
SIGNER_UUID=your_neynar_signer_uuid

# AI Providers
GROQ_API_KEY=your_groq_api_key
DEEPSEEK_API_KEY=your_deepseek_api_key
GEMINI_API_KEY=your_gemini_api_key

# Blockchain (Base Mainnet)
# Note: PRIVATE_KEY is only needed for deployment scripts, not for the running app
PRO_NFT_CONTRACT_ADDRESS=0x08944d1bdA93dA6157784ca40A7F45DAe832Dc5b
BASESCAN_API_KEY=your_basescan_api_key
ALCHEMY_API_KEY=your_alchemy_api_key
```

### 4. Run Locally
```bash
npm run dev
```

## 🚀 Deployment

### Web Application (Vercel)
The application is optimized for Vercel.

```bash
vercel --prod
```

### Smart Contract (Hardhat)
To deploy or update the smart contract:

1. Navigate to the contract folder:
   ```bash
   cd pro-access-nft-contract
   ```
2. Configure `hardhat.config.js` and `.env` with your deployer key.
3. Deploy to Base Mainnet:
   ```bash
   npx hardhat run scripts/deploy.js --network base
   ```
4. Verify on Basescan:
   ```bash
   npx hardhat verify --network base <CONTRACT_ADDRESS>
   ```

## 🔗 API Endpoints

- `POST /api/webhooks/mentions`: Receives cast mentions from Alchemy/Neynar.
- `GET /api/get-bookmarks`: Retrieves user bookmarks.
- `POST /api/pro-command`: Handles AI summary and translation requests (Pro only).
- `GET /api/nft/check-pro/:fid`: Checks if a user holds the Pro NFT.
- `POST /api/nft/verify-mint`: Verifies a new mint transaction on the backend.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

