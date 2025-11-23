const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("💼 Wallet Address:", deployer.address);
  
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("💰 Balance:", ethers.formatEther(balance), "ETH");
  
  if (balance < ethers.parseEther("0.001")) {
    console.log("\n⚠️  UYARI: Yetersiz bakiye!");
    console.log("📍 Adresinize test ETH gönderin:");
    console.log("   https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet");
    console.log("\n   Wallet: " + deployer.address);
  } else {
    console.log("\n✅ Bakiye yeterli! Deploy edebilirsiniz.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
