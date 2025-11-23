// NFT Contract ABI (only the functions we need)
const PRO_NFT_ABI = [
  // Read functions
  "function balanceOf(address owner) view returns (uint256)",
  "function tokenToFid(uint256 tokenId) view returns (uint256)",
  "function mintPrice() view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  
  // Write functions
  "function mintProAccess(uint256 fid) payable",
  "function airdropProAccess(address to, uint256 fid)",
  
  // Events
  "event ProAccessMinted(address indexed minter, uint256 indexed fid, uint256 tokenId)"
];

module.exports = { PRO_NFT_ABI };
