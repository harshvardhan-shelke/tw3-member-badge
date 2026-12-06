// Generate a membership voucher for a wallet (run by you / your backend; signer key stays private).
// Usage: SIGNER_KEY=0x... CONTRACT=0x... CHAIN_ID=84532 node scripts/sign-voucher.js <memberAddress> [validForSeconds]
const { Wallet } = require("ethers");

async function main() {
  const [member, ttl = "86400"] = process.argv.slice(2);
  const { SIGNER_KEY, CONTRACT, CHAIN_ID } = process.env;
  if (!member || !SIGNER_KEY || !CONTRACT || !CHAIN_ID) {
    console.error(
      "Usage: SIGNER_KEY=0x.. CONTRACT=0x.. CHAIN_ID=84532 node scripts/sign-voucher.js <member> [ttlSeconds]"
    );
    process.exit(1);
  }
  const wallet = new Wallet(SIGNER_KEY);
  const deadline = Math.floor(Date.now() / 1000) + Number(ttl);

  const signature = await wallet.signTypedData(
    { name: "TW3Badge", version: "1", chainId: Number(CHAIN_ID), verifyingContract: CONTRACT },
    {
      Claim: [
        { name: "to", type: "address" },
        { name: "deadline", type: "uint256" },
      ],
    },
    { to: member, deadline }
  );

  console.log(JSON.stringify({ member, deadline, signature }, null, 2));
}

main();
