// deploy.js
const hre = require("hardhat");
const { ethers } = require("hardhat");

async function main() {
  console.log("🚀 Starting deployment of ProAccessNFT...");

  // 1. Get the deployer account from Hardhat config
  const [deployer] = await ethers.getSigners();
  console.log("📝 Deploying contract with account:", deployer.address);

  // Check balance
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", ethers.formatEther(balance), "ETH");

  // 2. Set constructor arguments
  
  // Test price: 0.0001 ETH
  // (In production, you'd set this to ~$1.00 USD worth of ETH in wei)
  const initialPrice = ethers.parseEther("0.0005");
  const initialOwner = deployer.address;

  // 3. Get the Contract Factory
  const ProAccessNFT = await ethers.getContractFactory("ProAccessNFT");

  // 4. Deploy the contract
  console.log("💸 Deploying ProAccessNFT contract with price:", ethers.formatEther(initialPrice), "ETH");
  const proAccessNFT = await ProAccessNFT.deploy(initialOwner, initialPrice);

  // 5. Wait for the contract to be deployed
  await proAccessNFT.waitForDeployment();

  const contractAddress = await proAccessNFT.getAddress();
  console.log("✅ Contract successfully deployed to:", contractAddress);
  console.log("🔗 View on BaseScan:", `https://basescan.org/address/${contractAddress}`);

  // 6. Wait for Basescan to index it
  console.log("⏳ Waiting for 5 block confirmations...");
  const deployTx = proAccessNFT.deploymentTransaction();
  await deployTx.wait(5); // Wait for 5 blocks

  // 7. Verify the contract on Basescan
  console.log("🔍 Verifying contract on Basescan...");
  try {
    await hre.run("verify:verify", {
      address: contractAddress,
      constructorArguments: [
        initialOwner,
        initialPrice,
      ],
    });
    console.log("✅ Contract verification successful.");
  } catch (error) {
    console.error("❌ Contract verification failed:", error.message);
    if (error.message.includes("Reason: Already Verified")) {
      console.log("✅ Contract is already verified.");
    }
  }

  console.log("\n📋 Summary:");
  console.log("Contract Address:", contractAddress);
  console.log("Mint Price:", ethers.formatEther(initialPrice), "ETH");
  console.log("Owner:", initialOwner);
  console.log("\n💡 Add this to your backend .env:");
  console.log(`PRO_NFT_CONTRACT_ADDRESS="${contractAddress}"`);
}

// Handle errors
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
