import { transfer } from './lab/chain';
import { connectivity, balances, receipt } from './testnet/chain';
import { capabilities } from './testnet/merchant';
// Adapters are explicit. Failure is returned to the selected backend, never a fallback.
export const internalLedgerAdapter = { mode: 'internal-ledger' as const, submit: transfer };
export const publicTestnetAdapter = {
  mode: 'public-testnet' as const,
  async verifyCapabilities() { await connectivity(); await capabilities(); },
  balances, receipt,
};
export const localEvmAdapter = { mode: 'local-evm' as const, available: false,
  async submit(): Promise<never> { throw new Error('Local EVM execution is unavailable: no verified adapter or payment scheme installed'); } };
