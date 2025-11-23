const hre = require("hardhat");

async function main() {
  const contractAddress = "0xcb7F175423B249024f6E87D641176b4b03458061";
  const fid = 455470;
  
  console.log("🔍 Testing mint on deployed contract...");
  console.log("Contract:", contractAddress);
  console.log("FID:", fid);
  
  const [signer] = await hre.ethers.getSigners();
  console.log("Signer:", signer.address);
  
  const ProAccessNFT = await hre.ethers.getContractFactory("ProAccessNFT");
  const contract = ProAccessNFT.attach(contractAddress);
  
  const mintPrice = await contract.mintPrice();
  console.log("Mint Price:", hre.ethers.formatEther(mintPrice), "ETH");
  
  console.log("\n📝 Attempting mint...");
  try {
    const tx = await contract.mintProAccess(fid, { value: mintPrice });
    console.log("Transaction sent:", tx.hash);
    
    const receipt = await tx.wait();
    console.log("✅ Transaction confirmed in block:", receipt.blockNumber);
    console.log("Gas used:", receipt.gasUsed.toString());
    
    // Check events
    if (receipt.logs.length > 0) {
      console.log("\n📋 Events:");
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          console.log("- Event:", parsed.name);
          console.log("  Args:", parsed.args);
        } catch (e) {
          // Skip unparseable logs
        }
      }
    }
    
    // Check balance
    const balance = await contract.balanceOf(signer.address);
    console.log("\n💰 NFT Balance:", balance.toString());
    
  } catch (error) {
    console.log("❌ Mint failed:", error.message);
    if (error.data) {
      console.log("Error data:", error.data);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
