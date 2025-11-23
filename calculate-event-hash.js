const { ethers } = require('ethers');

// Event: ProAccessMinted(address indexed minter, uint256 indexed fid, uint256 tokenId)
const eventSignature = 'ProAccessMinted(address,uint256,uint256)';
const hash = ethers.id(eventSignature);

console.log(`Event Signature: ${eventSignature}`);
console.log(`Hash (Topic 0): ${hash}`);
