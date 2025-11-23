// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title ProAccessNFT
 * @dev A simple ERC721 token representing a "Pro" membership
 * for the Farcaster Assistant Bot.
 */
contract ProAccessNFT is ERC721, Ownable, Pausable {
    uint256 private _nextTokenId;

    // The price to mint one Pro NFT
    uint256 public mintPrice;

    // Mapping from Token ID to the Farcaster ID (fid) it was minted for
    mapping(uint256 => uint256) public tokenToFid;

    /**
     * @dev Event emitted when a new Pro NFT is minted.
     * This is what our backend will listen for.
     */
    event ProAccessMinted(
        address indexed minter,  // The wallet address that paid
        uint256 indexed fid,     // The Farcaster FID the pass is for
        uint256 tokenId
    );

    /**
     * @param _initialOwner The address that will own the contract (for withdrawing funds)
     * @param _initialPrice The price (in wei) to mint one NFT
     */
    constructor(address _initialOwner, uint256 _initialPrice)
        ERC721("Farcaster Assistant Pro", "FAPRO") // NFT Name, Symbol
        Ownable(_initialOwner)
    {
        mintPrice = _initialPrice;
    }

    /**
     * @dev Mints a Pro Access NFT to the caller (msg.sender).
     * This is the function our Miniapp will help the user call.
     * @param fid The Farcaster ID of the user buying the pass.
     */
    function mintProAccess(uint256 fid) public payable {
        // 1. Check if enough ETH was sent
        require(msg.value >= mintPrice, "ProAccessNFT: Insufficient ETH sent");

        // 2. Get the next available token ID
        uint256 tokenId = _nextTokenId++;

        // 3. Mint the NFT to the caller (msg.sender)
        // Using _mint instead of _safeMint to avoid smart wallet compatibility issues
        _mint(msg.sender, tokenId);

        // 4. Store the associated Farcaster ID
        tokenToFid[tokenId] = fid;
        
        // 5. Emit the event for our backend
        emit ProAccessMinted(msg.sender, fid, tokenId);
    }

    /**
     * @dev Allows the owner to mint a Pro Access NFT for a specific user for free (Airdrop).
     * @param to The address to receive the NFT.
     * @param fid The Farcaster ID of the user.
     */
    function airdropProAccess(address to, uint256 fid) public onlyOwner {
        uint256 tokenId = _nextTokenId++;
        _mint(to, tokenId);
        tokenToFid[tokenId] = fid;
        emit ProAccessMinted(to, fid, tokenId);
    }

    /**
     * @dev Base URI for computing tokenURI.
     * Our backend API will serve metadata from this path.
     */
    function _baseURI() internal view virtual override returns (string memory) {
        return "https://farmark.vercel.app/api/nft-metadata/";
    }

    /**
     * @dev Allows the owner to update the mint price.
     */
    function setPrice(uint256 _newPrice) public onlyOwner {
        mintPrice = _newPrice;
    }

    /**
     * @dev Allows the owner to withdraw the ETH balance from the contract.
     */
    function withdraw() public onlyOwner {
        (bool success, ) = payable(owner()).call{value: address(this).balance}("");
        require(success, "ProAccessNFT: ETH transfer failed");
    }

    /**
     * @dev Allows the owner to pause the contract (stops minting).
     */
    function pause() public onlyOwner {
        _pause();
    }

    /**
     * @dev Allows the owner to unpause the contract.
     */
    function unpause() public onlyOwner {
        _unpause();
    }

    /**
     * @dev Override _update to check for paused state.
     */
    function _update(address to, uint256 tokenId, address auth) internal override(ERC721) returns (address) {
        require(!paused(), "Pausable: paused");
        return super._update(to, tokenId, auth);
    }
}
