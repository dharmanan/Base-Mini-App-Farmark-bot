// Test sending the EXACT same transaction that failed from Farcaster
const hre = require("hardhat");

async function main() {
  const [signer] = await hre.ethers.getSigners();
  
  console.log('Testing RAW transaction with exact same data...\n');
  
  // Exact data from failed Farcaster transaction
  const to = "0xcb7F175423B249024f6E87D641176b4b03458061";
  const data = "0x8b3f7d7e000000000000000000000000000000000000000000000000000000000006f32e";
  const value = "100000000000000"; // 0.0001 ETH in wei
  
  console.log('From:', signer.address);
  console.log('To:', to);
  console.log('Value:', hre.ethers.formatEther(value), 'ETH');
  console.log('Data:', data);
  console.log('Data length:', data.length, 'characters');
  
  // Send raw transaction
  try {
    const tx = await signer.sendTransaction({
      to: to,
      data: data,
      value: value,
      gasLimit: 200000
    });
    
    console.log('\n✅ Transaction sent:', tx.hash);
    
    const receipt = await tx.wait();
    console.log('✅ Confirmed in block:', receipt.blockNumber);
    console.log('Gas used:', receipt.gasUsed.toString());
    console.log('Status:', receipt.status === 1 ? 'SUCCESS' : 'FAILED');
    
    if (receipt.logs.length > 0) {
      console.log('\n📋 Events emitted:', receipt.logs.length);
    }
    
  } catch (error) {
    console.log('\n❌ Transaction FAILED');
    console.log('Error:', error.message);
    if (error.data) {
      console.log('Revert data:', error.data);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
