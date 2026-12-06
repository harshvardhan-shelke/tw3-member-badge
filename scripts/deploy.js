// Usage: npx hardhat run scripts/deploy.js --network baseSepolia
// Env: PRIVATE_KEY (deployer, becomes owner), SIGNER_ADDRESS (optional, defaults to deployer),
//      METADATA_URI (optional, e.g. ipfs://<CID>/member.json)
const { ethers, network } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  const signer = process.env.SIGNER_ADDRESS || deployer.address;
  const uri = process.env.METADATA_URI || "ipfs://REPLACE_WITH_METADATA_CID/member.json";

  console.log(`Network: ${network.name}`);
  console.log(`Deployer/owner: ${deployer.address}`);
  console.log(`Voucher signer: ${signer}`);
  console.log(`Metadata URI: ${uri}`);

  const badge = await ethers.deployContract("TW3Badge", [deployer.address, signer, uri]);
  await badge.waitForDeployment();
  const address = await badge.getAddress();
  console.log(`TW3Badge deployed to: ${address}`);

  console.log(
    `\nVerify with:\nnpx hardhat verify --network ${network.name} ${address} ${deployer.address} ${signer} "${uri}"`
  );
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
