require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const { BASE_SEPOLIA_RPC_URL, PRIVATE_KEY, BASESCAN_API_KEY } = process.env;

// Use a dummy private key for compilation if not set
const defaultPrivateKey = "0000000000000000000000000000000000000000000000000000000000000001";

if (!BASE_SEPOLIA_RPC_URL || !PRIVATE_KEY || !BASESCAN_API_KEY) {
  console.warn("⚠️  Missing environment variables. Using defaults for compilation.");
  console.warn("⚠️  Make sure to set these before deployment:");
  console.warn("   - BASE_SEPOLIA_RPC_URL");
  console.warn("   - PRIVATE_KEY");
  console.warn("   - BASESCAN_API_KEY");
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  
  networks: {
    baseSepolia: {
      url: BASE_SEPOLIA_RPC_URL || "https://base-sepolia.g.alchemy.com/v2/demo",
      accounts: PRIVATE_KEY 
        ? [`0x${PRIVATE_KEY.replace(/^0x/, '')}`] 
        : [`0x${defaultPrivateKey}`],
      chainId: 84532,
      gasPrice: "auto",
    },
    baseMainnet: {
      url: process.env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org",
      accounts: PRIVATE_KEY 
        ? [`0x${PRIVATE_KEY.replace(/^0x/, '')}`] 
        : [`0x${defaultPrivateKey}`],
      chainId: 8453,
      gasPrice: "auto",
    },
  },

  etherscan: {
    apiKey: BASESCAN_API_KEY || "",
    customChains: [
      {
        network: "baseSepolia",
        chainId: 84532,
        urls: {
          apiURL: "https://api-sepolia.basescan.org/api",
          browserURL: "https://sepolia.basescan.org"
        }
      },
      {
        network: "baseMainnet",
        chainId: 8453,
        urls: {
          apiURL: "https://api.basescan.org/api",
          browserURL: "https://basescan.org"
        }
      }
    ]
  },
  sourcify: {
    enabled: false
  },
};
