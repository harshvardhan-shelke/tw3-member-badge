// Builds everything you need to verify TW3Badge by hand on Basescan (the "Standard-Json-Input"
// option), without an API key. This is the fallback if `npx hardhat verify` doesn't work for you.
//
// Run it on the machine that compiled the bytecode you deployed (same OpenZeppelin version,
// same contracts/), after `npx hardhat compile`:
//
//   OWNER=0x... SIGNER=0x... METADATA_URI=ipfs://... node scripts/verify-bundle.js
//
// Output (in ./verify, git-ignored):
//   standard-input.json   upload this on Basescan
//   constructor-args.txt  paste into "Constructor Arguments (ABI-encoded)"
const fs = require("fs");
const path = require("path");
const { AbiCoder, isAddress } = require("ethers");

const { OWNER, SIGNER, METADATA_URI } = process.env;
if (!isAddress(OWNER || "") || !isAddress(SIGNER || "") || !METADATA_URI) {
  console.error("Set OWNER, SIGNER (addresses) and METADATA_URI (string) to the exact values used at deploy time.");
  process.exit(1);
}

const dir = path.join(__dirname, "..", "artifacts", "build-info");
if (!fs.existsSync(dir)) {
  console.error("No artifacts/build-info found. Run `npx hardhat compile` first.");
  process.exit(1);
}

const SOURCE = "contracts/TW3Badge.sol";
const build = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".json") && !f.endsWith(".output.json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
  .find((b) => b.input && b.input.sources && b.input.sources[SOURCE]);

if (!build) {
  console.error(`No build-info contains ${SOURCE}. Run \`npx hardhat compile\` and try again.`);
  process.exit(1);
}

const local = fs.readFileSync(path.join(__dirname, "..", SOURCE), "utf8");
if (build.input.sources[SOURCE].content !== local) {
  console.error(`${SOURCE} has changed since the last compile. Run \`npx hardhat compile\` and try again.`);
  process.exit(1);
}

const out = path.join(__dirname, "..", "verify");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "standard-input.json"), JSON.stringify(build.input, null, 2));

const args = AbiCoder.defaultAbiCoder()
  .encode(["address", "address", "string"], [OWNER, SIGNER, METADATA_URI])
  .slice(2);
fs.writeFileSync(path.join(out, "constructor-args.txt"), args + "\n");

const { optimizer, evmVersion } = build.input.settings;
console.log("Wrote verify/standard-input.json and verify/constructor-args.txt\n");
console.log("On Basescan: Contract -> Verify & Publish, then choose:");
console.log("  Compiler type:   Solidity (Standard-Json-Input)");
console.log(`  Compiler version: v${build.solcLongVersion}`);
console.log("  License:         MIT");
console.log("  Upload verify/standard-input.json, paste constructor-args.txt when asked.");
console.log(`\n(Settings baked into the input: optimizer ${optimizer.enabled ? "on" : "off"}, ${optimizer.runs} runs, evm ${evmVersion})`);
