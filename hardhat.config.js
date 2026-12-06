require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const { PRIVATE_KEY, BASE_SEPOLIA_RPC, BASE_RPC, BASESCAN_API_KEY } = process.env;
const accounts = PRIVATE_KEY ? [PRIVATE_KEY] : [];

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun" },
  },
  networks: {
    baseSepolia: {
      url: BASE_SEPOLIA_RPC || "https://sepolia.base.org",
      chainId: 84532,
      accounts,
    },
    base: {
      url: BASE_RPC || "https://mainnet.base.org",
      chainId: 8453,
      accounts,
    },
  },
  // One Etherscan API V2 key covers Base and Base Sepolia. Sourcify needs no key.
  etherscan: {
    apiKey: BASESCAN_API_KEY || "",
  },
  sourcify: {
    enabled: true,
  },
};
