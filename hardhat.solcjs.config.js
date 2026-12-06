// Offline/sandbox helper: compiles with the bundled solc-js (same 0.8.24 compiler) instead of downloading a binary.
// Normal machines don't need this; use hardhat.config.js. Run: npx hardhat --config hardhat.solcjs.config.js test
const { subtask } = require("hardhat/config");
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require("hardhat/builtin-tasks/task-names");
const base = require("./hardhat.config.js");

subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD, async (args, hre, runSuper) => {
  if (args.solcVersion === "0.8.24") {
    return {
      compilerPath: require.resolve("solc/soljson.js"),
      isSolcJs: true,
      version: "0.8.24",
      longVersion: "0.8.24+commit.e11b9ed9",
    };
  }
  return runSuper();
});

module.exports = base;
