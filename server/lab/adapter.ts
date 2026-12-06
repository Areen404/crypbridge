import { transfer } from './chain';
export const internalLedgerAdapter = { mode: 'internal-ledger' as const, submit: transfer };
