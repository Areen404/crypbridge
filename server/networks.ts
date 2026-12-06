// Public configuration contains capability references only, never RPC URLs or credentials.
export const networkRegistry = [
  { id: 'internal-test', displayName: 'Internal test ledger', executionMode: 'internal-ledger', chainId: null,
    assets: [{ symbol: 'USDC', decimals: 6, contract: null }], rpcConfigurationRef: null, explorer: null,
    paymentSchemes: ['internal-exact'], availability: 'available', health: 'local' },
  { id: 'local-evm', displayName: 'Local EVM', executionMode: 'local-evm', chainId: null,
    assets: [], rpcConfigurationRef: null, explorer: null, paymentSchemes: [], availability: 'unavailable', health: 'adapter-not-installed' },
  { id: 'eip155:84532', displayName: 'Base Sepolia', executionMode: 'public-testnet', chainId: 84532,
    assets: [{ symbol: 'USDC', decimals: 6, contract: '0x036CbD53842c5426634e7929541eC2318f3dCF7e' }],
    rpcConfigurationRef: 'BASE_SEPOLIA_RPC_URL', explorer: 'https://sepolia.basescan.org', paymentSchemes: ['exact'],
    availability: 'requires-verification', health: 'Check RPC chain, token and facilitator capabilities before signing' },
] as const;
export function explorerUrl(mode: string, hash: string) {
  return mode === 'public-testnet' && /^0x[0-9a-fA-F]{64}$/.test(hash) ? `https://sepolia.basescan.org/tx/${hash}` : null;
}
