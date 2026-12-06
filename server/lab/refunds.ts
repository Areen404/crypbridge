import { db } from '../config';
import { AppError } from '../errors';
import { Scope, locked, owned, digest, emit } from './core';
import { transfer, index } from './chain';
import { grantEntitlement } from './fulfillment';
// Internal test authorization is explicitly scoped to the owning workspace operator.
export async function refund(scope: Scope, id: string, value: string, clientKey: string) {
  const p = await db.labPurchase.findUniqueOrThrow({ where: { id } });
  return locked(p.environmentId, async tx => {
    const env = await owned(p.environmentId, scope, tx);
    if (p.userId !== scope.userId) throw new AppError(403, 'REFUND_FORBIDDEN', 'Only the purchasing workspace operator can authorize a test refund');
    const refundId = `${id}:refund:${digest(clientKey)}`;
    const existing = await tx.labRefund.findUnique({ where: { id: refundId } });
    if (existing) {
      if (existing.amount !== value) throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'This refund key was already used with another amount');
      return existing;
    }
    const payment = await tx.labSettlement.findFirst({ where: { purchaseId: id, state: 'SETTLED' } });
    if (p.state !== 'COMPLETED' || !payment?.transactionId) throw new AppError(409, 'REFUND_REQUIRES_PAYMENT', 'A settled payment is required');
    const paid = await tx.labTransaction.findUniqueOrThrow({ where: { id: payment.transactionId } });
    const t = p.trusted as any;
    if (paid.status !== 'SUCCESS' || paid.tokenAmount !== p.amount || paid.tokenRecipient.toLowerCase() !== t.recipient.toLowerCase())
      throw new AppError(409, 'REFUND_REQUIRES_AUTHORIZED_PAYMENT', 'The original payment must match the approved terms');
    const previous = await tx.labRefund.findMany({ where: { purchaseId: id, state: 'SETTLED' } });
    const total = previous.reduce((n, r) => n + BigInt(r.amount), 0n) + BigInt(value);
    if (BigInt(value) <= 0n || total > BigInt(p.amount)) throw new AppError(409, 'REFUND_EXCEEDS_PAID', 'Cumulative refunds cannot exceed the original payment');
    const merchant = await tx.labWallet.findFirstOrThrow({ where: { environmentId: env.id, address: paid.tokenRecipient } });
    const approvalId = refundId + ':authorization';
    await tx.labMovementAuthorization.create({ data: { id: approvalId, environmentId: env.id, fromRole: merchant.role,
      recipient: paid.tokenSender, amount: value, signatureKind: 'EXPLICIT_INTERNAL_REFUND_AUTHORIZATION', approvedBy: scope.userId, createdAt: env.clock } });
    await tx.labRefund.create({ data: { id: refundId, purchaseId: id, environmentId: env.id, originalPaymentId: payment.id,
      authorizedBy: scope.userId, amount: value, state: 'AUTHORIZED' } });
    const movement = await transfer(tx, env.id, merchant.role, paid.tokenSender, value, approvalId, 'AUTHORIZED_REFUND', id);
    const result = await tx.labRefund.update({ where: { id: refundId }, data: { state: 'SETTLED', transactionId: movement.id } });
    await grantEntitlement(tx, p);
    if (total === BigInt(p.amount)) await tx.labEntitlement.update({ where: { purchaseId: id }, data: { status: 'REVOKED', error: null } });
    await emit(tx, env.id, 'REFUND_SETTLED', 'authorized-operator', { originalPaymentId: payment.id, refundId, amount: value,
      entitlement: total === BigInt(p.amount) ? 'REVOKED' : 'RETAINED', executionMode: 'internal-ledger' }, id, movement.id);
    await index(tx, env.id);
    return result;
  });
}
