// Configuración aislada para los 5 casos de la imagen.
// Evita compilar los contratos de práctica (pragma 0.8.34) y usa el solc 0.8.24 local.
require('@nomicfoundation/hardhat-toolbox');
const { subtask } = require('hardhat/config');
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require('hardhat/builtin-tasks/task-names');

subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async ({ solcVersion }, _hre, runSuper) => {
  if (solcVersion !== '0.8.24') return runSuper();
  return {
    compilerPath: require.resolve('solc/soljson.js'),
    isSolcJs: true,
    version: '0.8.24',
    longVersion: require('solc').version(),
  };
});

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: '0.8.24',
  paths: {
    sources: './contracts/casos',
    tests: './test/casos',
    cache: './cache-casos',
    artifacts: './artifacts-casos',
  },
  networks: {
    hardhat: { chainId: 31337 },
  },
  mocha: { timeout: 60000 },
};
