// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title TW3Badge
/// @notice A single, soulbound (non-transferable) TW3 membership badge.
///         Holding one = being a TW3 member. Other apps/contracts/Discord bots can
///         verify membership with `isMember(address)`.
///         Members join with a voucher signed by `signer`, or the owner can airdrop.
///         The owner can revoke a membership; members can also leave (burn) their own.
contract TW3Badge is ERC721, Ownable, EIP712 {
    bytes32 private constant CLAIM_TYPEHASH = keccak256("Claim(address to,uint256 deadline)");

    address public signer;
    string public metadataURI; // same metadata for every member (ipfs://...)
    bool public claimOpen = true;
    uint256 public maxSupply; // 0 = unlimited
    uint256 public totalMembers; // currently active members
    uint256 public nextTokenId = 1;

    /// @notice tokenId of each member's badge (0 = none)
    mapping(address member => uint256 tokenId) public memberTokenId;

    event MemberJoined(address indexed member, uint256 indexed tokenId);
    event MemberRemoved(address indexed member, uint256 indexed tokenId);
    event SignerUpdated(address indexed signer);
    event MetadataUpdated(string uri);
    event ClaimOpenUpdated(bool open);
    event MaxSupplyUpdated(uint256 maxSupply);

    error ClaimClosed();
    error AlreadyMember();
    error NotMember();
    error SoldOut();
    error VoucherExpired();
    error InvalidSignature();
    error Soulbound();

    constructor(address initialOwner, address initialSigner, string memory uri)
        ERC721("TW3 Member Badge", "TW3M")
        Ownable(initialOwner)
        EIP712("TW3Badge", "1")
    {
        signer = initialSigner;
        metadataURI = uri;
        emit SignerUpdated(initialSigner);
        emit MetadataUpdated(uri);
    }

    // ---------------------------------------------------------------- verify

    /// @notice Use this from other contracts, bots, or your frontend to check membership.
    function isMember(address account) public view returns (bool) {
        return memberTokenId[account] != 0;
    }

    // ----------------------------------------------------------------- join

    /// @notice Join TW3 using a voucher signed by `signer`.
    function claim(uint256 deadline, bytes calldata signature) external {
        if (!claimOpen) revert ClaimClosed();
        if (block.timestamp > deadline) revert VoucherExpired();

        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(CLAIM_TYPEHASH, msg.sender, deadline)));
        if (ECDSA.recover(digest, signature) != signer) revert InvalidSignature();

        _join(msg.sender);
    }

    /// @notice Owner airdrop (works even when public claiming is closed).
    function airdrop(address[] calldata recipients) external onlyOwner {
        for (uint256 i = 0; i < recipients.length; i++) {
            _join(recipients[i]);
        }
    }

    function _join(address to) internal {
        if (isMember(to)) revert AlreadyMember();
        if (maxSupply != 0 && totalMembers >= maxSupply) revert SoldOut();

        uint256 tokenId = nextTokenId++;
        memberTokenId[to] = tokenId;
        totalMembers += 1;
        _safeMint(to, tokenId);
        emit MemberJoined(to, tokenId);
    }

    // ---------------------------------------------------------------- leave

    /// @notice Owner removes a member (e.g. rule-breaker, compromised wallet).
    function revoke(address member) external onlyOwner {
        _remove(member);
    }

    /// @notice Members can burn their own badge.
    function leave() external {
        _remove(msg.sender);
    }

    function _remove(address member) internal {
        uint256 tokenId = memberTokenId[member];
        if (tokenId == 0) revert NotMember();
        delete memberTokenId[member];
        totalMembers -= 1;
        _burn(tokenId);
        emit MemberRemoved(member, tokenId);
    }

    // ---------------------------------------------------------------- admin

    function setSigner(address newSigner) external onlyOwner {
        signer = newSigner;
        emit SignerUpdated(newSigner);
    }

    function setMetadataURI(string calldata uri) external onlyOwner {
        metadataURI = uri;
        emit MetadataUpdated(uri);
    }

    function setClaimOpen(bool open) external onlyOwner {
        claimOpen = open;
        emit ClaimOpenUpdated(open);
    }

    /// @notice 0 = unlimited. Does not remove existing members if set below current count.
    function setMaxSupply(uint256 newMax) external onlyOwner {
        maxSupply = newMax;
        emit MaxSupplyUpdated(newMax);
    }

    // ------------------------------------------------------------ soulbound

    /// @dev Mints (from == 0) and burns (to == 0) are allowed; wallet-to-wallet transfers are not.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) revert Soulbound();
        return super._update(to, tokenId, auth);
    }

    // ------------------------------------------------------------- metadata

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return metadataURI;
    }
}
