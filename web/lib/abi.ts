import { parseAbi } from "viem";

/** The subset of the TW3Badge ABI the app needs (errors included so reverts decode nicely). */
export const badgeAbi = parseAbi([
  "function claim(uint256 deadline, bytes signature)",
  "function isMember(address account) view returns (bool)",
  "function memberTokenId(address member) view returns (uint256)",
  "function totalMembers() view returns (uint256)",
  "function maxSupply() view returns (uint256)",
  "function claimOpen() view returns (bool)",
  "error ClaimClosed()",
  "error AlreadyMember()",
  "error SoldOut()",
  "error VoucherExpired()",
  "error InvalidSignature()",
]);
