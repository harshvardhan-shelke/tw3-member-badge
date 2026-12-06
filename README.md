# TW3 Member Badge

[![CI](https://github.com/batmanplays69/tw3-member-badge/actions/workflows/ci.yml/badge.svg)](https://github.com/batmanplays69/tw3-member-badge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Solidity 0.8.24](https://img.shields.io/badge/solidity-0.8.24-363636)
![Base Sepolia](https://img.shields.io/badge/network-Base%20Sepolia-0052ff)

<p align="center"><img src="docs/badge-spin.gif" width="240" alt="Spinning TW3 member badge"></p>

A **soulbound (non-transferable) ERC-721 membership badge** for [TW3 (Turismo Web3)](https://x.com/TW3OfficiaL), a web3 gaming community.
Holding the badge is the proof of membership. Anyone, including other contracts and bots, can verify it with one call: `isMember(address)`.

It ships as a complete small dApp: the Solidity contract, a Hardhat test suite, deploy scripts, and a Next.js claim app where members redeem an invite code for a server-signed EIP-712 voucher and mint their badge.

| | |
|---|---|
| **Network** | Base Sepolia (testnet) |
| **Contract** | `CONTRACT_ADDRESS` ([Basescan](https://sepolia.basescan.org/address/CONTRACT_ADDRESS)) |
| **Live app** | `https://YOUR-APP.vercel.app` |

<p align="center"><img src="docs/claim-page.png" width="640" alt="The TW3 claim app"></p>

> The screenshot is the production build running against a local test chain seeded with three members, using the app's real "Verify a member" check.

## Features

- **Soulbound:** wallet-to-wallet transfers revert; only mint and burn are allowed.
- **One badge per wallet:** `memberTokenId` tracks each member's badge.
- **Gated claiming with EIP-712 vouchers:** an off-chain signer authorizes `(wallet, deadline)`; the member submits it and pays their own gas. The allowlist never touches the chain.
- **Admin controls:** airdrop, revoke, open/close claiming, supply cap, metadata update, signer rotation.
- **Self-service exit:** members can `leave()` (burn) their own badge.
- **Verifiable by anyone:** `isMember(address)` for dApps, bots and other contracts.
- **Claim app:** wallet connect, network switching, human-readable revert messages, and a public "Verify a member" lookup.

## How it works

```mermaid
sequenceDiagram
  autonumber
  actor M as Member
  participant W as Claim app
  participant A as API route /api/voucher
  participant C as TW3Badge contract

  M->>W: Connect wallet and enter invite code
  W->>A: POST address and code
  A->>A: Rate limit, constant-time code check
  A->>C: Read isMember to avoid wasting a voucher
  A-->>W: deadline and EIP-712 signature from the signer key
  W->>C: Simulate claim, then send claim
  C->>C: Check open, deadline, signer, one per wallet
  C-->>M: Mint soulbound badge
```

The voucher is typed data, `Claim(address to, uint256 deadline)`, under the domain `TW3Badge / 1 / chainId / contract`. Binding it to the contract and chain stops a voucher from being replayed elsewhere. Binding it to the member's address stops it from being used by anyone else.

### Roles

| Role | Holds | Can |
|---|---|---|
| **Owner** | Admin key (use a multisig on mainnet) | Airdrop, revoke, open/close claims, set supply cap, update metadata, rotate signer |
| **Signer** | Hot key on the server | Sign claim vouchers only; has no on-chain admin power |
| **Member** | Their own wallet | Claim with a voucher, leave, be verified |

## Contract API

| Function | Access | Purpose |
|---|---|---|
| `isMember(address)` | anyone | Membership check |
| `memberTokenId(address)` | anyone | The member's token id (0 if none) |
| `claim(uint256 deadline, bytes signature)` | member | Mint with a signer voucher |
| `leave()` | member | Burn your own badge |
| `airdrop(address[])` | owner | Mint directly, even when claiming is closed |
| `revoke(address)` | owner | Remove a member's badge |
| `setClaimOpen(bool)` | owner | Open or close voucher claiming |
| `setMaxSupply(uint256)` | owner | Cap active members (0 = unlimited) |
| `setMetadataURI(string)` | owner | Change the metadata for every badge |
| `setSigner(address)` | owner | Rotate the voucher signer |

Custom errors: `ClaimClosed`, `AlreadyMember`, `NotMember`, `SoldOut`, `VoucherExpired`, `InvalidSignature`, `Soulbound`.
Events: `MemberJoined`, `MemberRemoved`, `SignerUpdated`, `MetadataUpdated`, `ClaimOpenUpdated`, `MaxSupplyUpdated`.

## Repository layout

```
contracts/TW3Badge.sol        The contract (OpenZeppelin v5: ERC721, Ownable, EIP712, ECDSA)
test/                         25 Hardhat tests (behaviour, edge cases, security properties)
scripts/deploy.js             Deploy to any configured network
scripts/sign-voucher.js       CLI to sign a voucher by hand
scripts/verify-bundle.js      Builds Basescan "Standard-Json-Input" files (no API key needed)
hardhat.solcjs.config.js      Optional: compile with bundled solc-js if the native compiler can't be downloaded
web/                          Next.js 15 + wagmi + viem claim app (incl. /api/voucher)
docs/                         Badge art and screenshots
.github/workflows/ci.yml      Compile, test, coverage; type-check and build the web app
```

## Quick start

Requires Node 20+.

```bash
npm install
npm test            # 25 tests
npm run coverage    # solidity-coverage
```

If your network blocks Hardhat's compiler download, run any Hardhat command with
`--config hardhat.solcjs.config.js` (for example `npx hardhat --config hardhat.solcjs.config.js test`).

### Run the claim app locally

```bash
cd web
npm install
cp .env.example .env.local   # fill in the values, see below
npm run dev
```

| Variable | Where | Meaning |
|---|---|---|
| `NEXT_PUBLIC_CHAIN_ID` | public | `84532` (Base Sepolia) or `8453` (Base) |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | public | Deployed `TW3Badge` address |
| `NEXT_PUBLIC_RPC_URL` | public, optional | Your own RPC endpoint |
| `SIGNER_KEY` | **server only** | Private key of the address set as `signer` on the contract |
| `INVITE_CODES` | **server only** | Comma-separated codes members enter to get a voucher |

Never prefix secrets with `NEXT_PUBLIC_`; those are shipped to the browser.

## Deploy

1. Copy `.env.example` to `.env` and set `PRIVATE_KEY` (a **testnet-only** wallet with Base Sepolia ETH).
2. Upload the badge image and a metadata JSON to IPFS (e.g. Pinata). The badge art is in [`docs/`](docs/).

   ```json
   {
     "name": "TW3 Member",
     "description": "Official member of TW3 (Turismo Web3).",
     "image": "ipfs://<IMAGE_CID>",
     "attributes": [{ "trait_type": "Community", "value": "TW3" }]
   }
   ```
3. Deploy (PowerShell: set `$env:METADATA_URI` first):

   ```bash
   SIGNER_ADDRESS=0x... METADATA_URI=ipfs://<JSON_CID> npm run deploy:sepolia
   ```

   `SIGNER_ADDRESS` is the wallet whose key goes in the web app's `SIGNER_KEY`. Use a different wallet from the owner.

### Verify the source on Basescan

```bash
npx hardhat verify --network baseSepolia <contract> <owner> <signer> "<metadata uri>"
```

This uses Sourcify and, if `BASESCAN_API_KEY` is set, Etherscan's V2 API. If it fails, use the manual route: run the bundler on the machine that compiled the deployed bytecode, then upload the files on Basescan (**Verify & Publish → Solidity (Standard-Json-Input)**).

```bash
npx hardhat compile
OWNER=0x... SIGNER=0x... METADATA_URI=ipfs://... npm run verify:bundle
# -> verify/standard-input.json and verify/constructor-args.txt
```

The script refuses to run if the compiled source doesn't match `contracts/TW3Badge.sol`.

### Deploy the claim app (Vercel)

Import the repo, set **Root Directory** to `web`, and add the five variables above. Redeploy after changing any `NEXT_PUBLIC_*` value; they are baked in at build time.

## Testing

- **25 tests, 100% statement, branch, function and line coverage** of `TW3Badge.sol` (solidity-coverage).
- Covers the happy path plus wrong signer, wrong wallet, wrong contract (domain separation), tampered deadline, expired voucher, closed claims, sold-out, soulbound transfers, revoke/leave/re-join, admin-only access, signer rotation and ERC-165 support.
- CI compiles, tests, measures coverage, and type-checks and builds the web app on every push.
- The `/api/voucher` route was checked against the contract on a local chain with chain id 84532: its signatures are accepted on-chain, and bad codes, bad addresses, existing members and wrong-wallet use are all rejected. There are no automated UI tests for the web app.

## Design decisions & limitations

### Decisions

- **Soulbound by overriding `_update`.** OpenZeppelin v5 routes mint, transfer and burn through `_update`. Allowing it only when `from` or `to` is the zero address gives mint and burn but blocks every transfer path (`transferFrom`, both `safeTransferFrom`s), with a single check instead of overriding each function.
- **Vouchers instead of an on-chain allowlist.** Putting every eligible wallet on-chain costs gas and leaks the list. A signed `(wallet, deadline)` voucher keeps eligibility checks off-chain (invite code today, Discord role or anything else later) while the chain enforces the rules that matter. The signer can be rotated with `setSigner`.
- **The member pays gas, and the voucher is short-lived.** The API signs vouchers with a 15-minute lifetime, which limits the window for misuse of a leaked voucher.
- **One badge per wallet, tracked by `memberTokenId`.** Membership is a single mapping read, which keeps `isMember` cheap enough for other contracts to call.
- **Revocation and exit.** An owner can remove a bad actor, and members can leave. Both free a slot under the supply cap.
- **Custom errors and a simulate-first claim flow.** The app simulates `claim` before asking the wallet to sign, so failures show a readable reason instead of a failed transaction.
- **One shared metadata URI.** Every badge is identical, so a single mutable URI is simpler than per-token storage.
- **Not upgradeable.** Less attack surface and nothing to trust. Logic changes mean a redeploy.

### Known limitations

1. **Vouchers have no nonce.** An unexpired voucher can be reused to re-join after the owner revokes that wallet. The 15-minute lifetime limits this, and rotating the signer invalidates everything outstanding. A test (`KNOWN LIMITATION`) documents the behaviour. A per-voucher nonce or id would close it.
2. **The owner is powerful.** One key can airdrop, revoke, rewrite metadata and rotate the signer. That fits a community-run credential, but on mainnet it should be a multisig (e.g. Safe).
3. **The signer is a hot key on the server.** If it leaks, anyone can mint badges until you call `setSigner`. Use a dedicated wallet that holds nothing, and never reuse the owner key.
4. **Invite codes are shared secrets, and the rate limit is best-effort.** The limiter is in-memory per server instance, so serverless deployments don't share it. For real use, gate on something harder to share (Discord OAuth role check, per-person codes) and use a shared store such as Redis for rate limiting.
5. **One wallet is not one person.** Anyone with several wallets and codes can hold several badges. This is a credential for a community, not proof of personhood.
6. **Not ERC-5192.** Wallets and marketplaces can't detect the badge as locked, because there is no `locked(tokenId)` function. Adding it is a small change.
7. **Metadata is mutable and off-chain.** `setMetadataURI` lets the owner change every badge's metadata, and the artwork lives on IPFS (pin it, e.g. with Pinata). Freeze the URI or pin redundantly for permanence.
8. **Testnet NFT thumbnails.** Wallets often don't render NFT media on testnets, even when the token and its metadata are valid. Check `tokenURI` and the IPFS links directly if a thumbnail is blank.
9. **No audit.** This is a learning and portfolio project. Don't use it for anything with monetary value without an independent review.

### Before mainnet

Multisig owner, separate signer key (ideally in a managed secret store), nonce-based vouchers, a stronger eligibility gate, shared rate limiting, ERC-5192, verified source, frozen or redundantly pinned metadata, and an independent audit.

## Tech stack

Solidity 0.8.24 · OpenZeppelin Contracts v5 · Hardhat · ethers v6 · Next.js 15 · React 19 · wagmi 2 · viem 2 · TypeScript · GitHub Actions

## License

[MIT](LICENSE)
