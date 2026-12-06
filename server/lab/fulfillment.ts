import { db } from '../config';
import { AppError } from '../errors';
import { Scope, Tx, locked, owned, emit } from './core';

// Payment and entitlement are committed together; delivery never changes payment state.
export async function grantEntitlement(tx: Tx, p: any) {
  const t = p.trusted as any;
  return tx.labEntitlement.upsert({ where: { purchaseId: p.id }, update: {}, create: {
    purchaseId: p.id, environmentId: p.environmentId, userId: p.userId,
    productId: p.productId, resourceId: t.resourceId || p.productId,
  }});
}
export async function fulfill(scope: Scope, id: string) {
  const purchase = await db.labPurchase.findFirst({ where: { id, userId: scope.userId } });
  if (!purchase) throw new AppError(404, 'PURCHASE_NOT_FOUND', 'Purchase not found in this workspace');
  return locked(purchase.environmentId, async tx => {
    await owned(purchase.environmentId, scope, tx);
    const p = await tx.labPurchase.findUniqueOrThrow({ where: { id } });
    const trusted = p.trusted as any;
    const settlements = await tx.labSettlement.findMany({ where: { purchaseId: id, state: 'SETTLED' } });
    const proof = await tx.labTransaction.findFirst({ where: {
      id: { in: settlements.map(s => s.transactionId).filter((s): s is string => !!s) },
      purchaseId: id, status: 'SUCCESS', confirmations: { gte: 1 }, tokenAmount: p.amount,
    }});
    if (p.userId !== scope.userId || p.state !== 'COMPLETED' || !proof || proof.tokenRecipient.toLowerCase() !== trusted.recipient.toLowerCase())
      throw new AppError(402, 'PAYMENT_REQUIRED', 'A confirmed authorized payment is required. Check payment details before retrying.');
    let entitlement = await grantEntitlement(tx, p); // safe lazy migration of historical purchases
    if (entitlement.status === 'REVOKED') throw new AppError(403, 'ENTITLEMENT_REVOKED', 'This purchase was fully refunded. Resource access is revoked.');
    if (!trusted.productContent || typeof trusted.productContent !== 'string' || entitlement.resourceId !== (trusted.resourceId || p.productId)) {
      entitlement = await tx.labEntitlement.update({ where: { purchaseId: id }, data: { status: 'FAILED', error: 'Purchased content is unavailable. Retry fulfillment; you will not be charged again.', attempts: { increment: 1 } } });
      return { entitlement, content: null };
    }
    // Deliberate fault is restricted to an isolated internal scenario, never a merchant URL.
    const fault = await tx.labEvent.findFirst({ where: { purchaseId: id, type: 'FULFILLMENT_FAULT' } });
    if (fault && entitlement.attempts === 0) {
      entitlement = await tx.labEntitlement.update({ where: { purchaseId: id }, data: { status: 'FAILED', error: 'Internal delivery fault. Retry fulfillment without another payment.', attempts: { increment: 1 } } });
      return { entitlement, content: null };
    }
    if (entitlement.status !== 'DELIVERED') {
      entitlement = await tx.labEntitlement.update({ where: { purchaseId: id }, data: { status: 'DELIVERED', error: null, attempts: { increment: 1 } } });
      await emit(tx, p.environmentId, 'ENTITLEMENT_DELIVERED', 'fulfillment', { resourceId: entitlement.resourceId }, id);
    }
    return { entitlement, content: trusted.productContent as string, name: trusted.productName,
      category: trusted.category || (await tx.labProduct.findUnique({ where: { id: p.productId } }))?.category,
      format: trusted.fulfillmentType || 'text', executionMode: 'internal-ledger',
      downloadUrl: `/api/lab/purchases/${id}/resource?download=1`, sampleUrl: `/api/lab/purchases/${id}/sample` };
  });
}
