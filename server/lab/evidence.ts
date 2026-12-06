import { digest } from './core';
/** Read-only views derived from persisted records, never from optimistic UI state. */
export function payloadDiff(before: any, after: any, path = ''): any[] {
  if (digest(before) === digest(after)) return [];
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(key => payloadDiff(before[key], after[key], path ? `${path}.${key}` : key));
  }
  return [{ path, before: before ?? 'Unavailable', after: after ?? 'Unavailable' }];
}
export function walletImpact(wallets: any[], ledger: any[], transactions: any[], beforeClock: number, afterClock: number) {
  const txById = new Map(transactions.map(t => [t.id, t]));
  const at = (wallet: any, clock: number) => ledger.filter(e => e.walletId === wallet.id && e.asset === 'USDC' &&
    (e.kind === 'GENESIS_ALLOCATION' || (txById.get(e.transactionId)?.timestamp ?? Infinity) <= clock))
    .reduce((sum, e) => sum + BigInt(String(e.delta)), 0n);
  return wallets.map(w => {
    const before = at(w, beforeClock), after = at(w, afterClock);
    return { role: w.role, address: w.address, before: before.toString(), after: after.toString(), delta: (after - before).toString() };
  });
}

export async function capturePurchaseBalances(tx: import('./core').Tx, environmentId: string) {
  const wallets = await tx.labWallet.findMany({ where: { environmentId }, orderBy: { role: 'asc' } });
  const sums = await tx.labLedger.groupBy({ by: ['walletId'], where: { environmentId, asset: 'USDC' }, _sum: { delta: true } });
  return wallets.map(w => ({ walletId: w.id, role: w.role, address: w.address,
    usdcAtomic: sums.find(s => s.walletId === w.id)?._sum.delta?.toFixed(0) || '0' }));
}
/** Attribute changes only to this purchase, even when other purchases share the environment. */
export function purchaseWalletImpact(wallets: any[], ledger: any[], transactions: any[], attempts: any[]) {
  const captured = attempts.find(a => Array.isArray(a.result?.balanceBefore))?.result.balanceBefore;
  const transactionIds = new Set(transactions.map(t => t.id));
  const entries = ledger.filter(e => transactionIds.has(e.transactionId) && e.asset === 'USDC');
  const firstSequence = entries.length ? Math.min(...entries.map(e => e.sequence)) : null;
  const value = (entry: any) => BigInt(entry.delta?.toFixed ? entry.delta.toFixed(0) : String(entry.delta));
  return [...wallets].sort((a,b) => a.role.localeCompare(b.role)).map(w => {
    const saved = captured?.find((s: any) => s.walletId === w.id);
    const before = saved ? BigInt(saved.usdcAtomic) : firstSequence !== null
      ? ledger.filter(e => e.walletId === w.id && e.asset === 'USDC' && e.sequence < firstSequence).reduce((n,e)=>n+value(e),0n) : null;
    const delta = entries.filter(e => e.walletId === w.id).reduce((n,e)=>n+value(e),0n);
    return { role: w.role, address: w.address, asset: 'USDC', before: before?.toString() ?? null,
      after: before === null ? null : (before + delta).toString(), delta: delta.toString(), attribution: 'THIS_PURCHASE_LEDGER_ENTRIES_ONLY' };
  });
}
