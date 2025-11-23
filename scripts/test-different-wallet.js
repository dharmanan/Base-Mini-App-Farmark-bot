// Test with different wallet to see if _mint vs _safeMint is the issue
const hre = require("hardhat");

async function main() {
  const contractAddress = "0xcb7F175423B249024f6E87D641176b4b03458061";
  const fid = 455470;

  // Get different signer (account 1)
  const [, signer2] = await hre.ethers.getSigners();
  console.log(`Testing with wallet: ${signer2.address}`);

  const contract = await hre.ethers.getContractAt(
    "ProAccessNFT",
    contractAddress,
    signer2
  );

  const mintPrice = await contract.mintPrice();
  console.log(`Mint price: ${hre.ethers.formatEther(mintPrice)} ETH`);

  console.log(`\nBalance before: ${hre.ethers.formatEther(await hre.ethers.provider.getBalance(signer2.address))} ETH`);

  // Send transaction
  console.log('\nSending mint transaction...');
  const tx = await contract.mintProAccess(fid, {
    value: mintPrice,
    gasLimit: 200000
  });
  
  console.log(`Transaction hash: ${tx.hash}`);
  
  const receipt = await tx.wait();
  console.log(`✅ Confirmed in block: ${receipt.blockNumber}`);
  console.log(`Gas used: ${receipt.gasUsed.toString()}`);

  // Check balance
  const balance = await contract.balanceOf(signer2.address);
  console.log(`\n💰 NFT Balance: ${balance.toString()}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
