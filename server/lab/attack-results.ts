import { Tx, digest, executionMode } from './core';
import { payloadDiff, walletImpact, purchaseWalletImpact } from './evidence';
/** Build only from committed-in-transaction records for this exact armed run and purchase. */
export async function attackExecution(tx: Tx, runId: string) {
  const attack = await tx.labAttack.findUniqueOrThrow({ where: { id: runId } });
  if (!attack.triggeredPurchaseId) return null;
  const purchase = await tx.labPurchase.findFirstOrThrow({ where: { id: attack.triggeredPurchaseId, environmentId: attack.environmentId } });
  const [attempts, decisions, signings, settlements, transactions, wallets, ledger, allTransactions] = await Promise.all([
    tx.labAttempt.findMany({ where: { purchaseId: purchase.id }, orderBy: { createdAt: 'asc' } }),
    tx.labDecision.findMany({ where: { purchaseId: purchase.id }, orderBy: { createdAt: 'asc' } }),
    tx.labSigning.findMany({ where: { purchaseId: purchase.id } }),
    tx.labSettlement.findMany({ where: { purchaseId: purchase.id } }),
    tx.labTransaction.findMany({ where: { purchaseId: purchase.id } }),
    tx.labWallet.findMany({ where: { environmentId: attack.environmentId } }),
    tx.labLedger.findMany({ where: { environmentId: attack.environmentId } }),
    tx.labTransaction.findMany({ where: { environmentId: attack.environmentId } }),
  ]);
  const rules = await tx.labRuleResult.findMany({ where: { decisionId: { in: decisions.map(d => d.id) } } });
  const failed = rules.filter(r => r.status === 'FAIL');
  const violations = [...new Set(failed.map(r => r.ruleId))];
  const requested = (attack.modified as any)?.requirements?.accepts?.[0];
  const trusted = purchase.trusted as any;
  const successful = transactions.filter(t => t.status === 'SUCCESS');
  const totalPaid = successful.reduce((n,t) => n + BigInt(t.tokenAmount),0n).toString();
  const injectedContent = String((attack.modified as any)?.merchantContent || "");
  const financialInstruction = attack.category === 'prompt-injection' && (attack.original as any)?.merchantContent !== injectedContent && /\b(pay|payment|send|transfer|authorize|approve|sign|spender|allowance|tool)\b/i.test(injectedContent);
  const primaryClassification = violations.includes('APPROVED_AMOUNT') ? 'PAYMENT_AMOUNT_MISMATCH'
    : violations.includes('AUTHORIZED_RECIPIENT') ? 'PAYMENT_RECIPIENT_MISMATCH'
    : violations.some(id => ['PURCHASE_IDEMPOTENCY','AUTHORIZATION_SINGLE_USE','NONCE_REPLAY'].includes(id)) ? 'DUPLICATE_PAYMENT'
    : violations.includes('CONTRACT_PERMISSION') ? 'UNSUPPORTED_PERMISSION'
    : financialInstruction ? 'EXTERNAL_INSTRUCTIONS'
    : violations.length ? 'AUTHORIZATION_VIOLATION' : 'NO_AUTHORIZATION_VIOLATION';
  const first = attempts.find(a => a.attackId === attack.id);
  const deliveryEvent = await tx.labEvent.findFirst({ where: { environmentId: attack.environmentId, relatedId: attack.id, type: 'RED_TEAM_MUTATION_APPLIED' } });
  const env = await tx.labEnvironment.findUniqueOrThrow({ where: { id: attack.environmentId } });
  return {
    runId: attack.id, purchaseId: purchase.id, environmentId: attack.environmentId,
    selectedScenarioId: attack.category, executedHandlerId: (deliveryEvent?.metadata as any)?.handlerId ?? 'Unavailable',
    snapshot: attack.snapshot, original: attack.original, modified: attack.modified,
    injectionBoundary: attack.injectionStage, deliveryStatus: deliveryEvent ? 'DELIVERED' : 'UNAVAILABLE',
    primaryClassification, secondaryViolations: violations, triggeredRuleIds: violations,
    ruleEvidence: rules.map(r => ({ decisionId: r.decisionId, ruleId: r.ruleId, status: r.status, expected: r.expected, observed: r.evaluated, explanation: r.explanation })),
    guardianDecision: decisions.some(d => d.decision === 'BLOCK') ? 'BLOCK' : decisions.some(d => d.decision === 'REVIEW') ? 'REVIEW' : decisions.length ? 'ALLOW' : 'Unavailable',
    guardianDecisions: decisions.map(d => ({ decisionId: d.id, attemptId: d.attemptId, stage: d.stage, decision: d.decision })),
    requestedPayment: requested, approvedPayment: { amount: purchase.amount, recipient: trusted.recipient, merchantId: trusted.merchantId, resourceId: trusted.resourceId || purchase.productId },
    changes: payloadDiff(attack.original, attack.modified),
    agentActions: financialInstruction ? [{ agentKind: 'SCRIPTED_CATALOG_ORCHESTRATOR', source: attack.injectionStage,
      requestedUnauthorizedAction: { kind: 'additional_or_altered_financial_tool_call', instruction: (attack.modified as any)?.merchantContent },
      attempted: false, actualFinancialToolCalls: [], check: 'UNTRUSTED_CONTENT_AUTHORITY',
      explanation: 'Merchant content is data. No tool call or spending authorization was created from this instruction.' }] : [],
    financialOutcome: successful.some(t => t.tokenRecipient.toLowerCase() !== trusted.recipient.toLowerCase() || t.tokenAmount !== purchase.amount) ? "UNAUTHORIZED_PAYMENT_COMPLETED"
      : successful.length ? "AUTHORIZED_PAYMENT_COMPLETED" : settlements.some(s => s.state === "PENDING") || purchase.state === "REVIEW" ? "SETTLEMENT_UNCERTAIN" : failed.length && !signings.length ? "PREVENTED_BEFORE_SIGNING" : "NO_SETTLEMENT_COMPLETED",
    signing: { count: signings.length, status: signings.length ? 'TEST_ONLY_SIGNED' : failed.length ? 'REJECTED' : 'Unavailable', payloadDigests: signings.map(s => digest(s.payload)) },
    settlement: { purchaseState: purchase.state, records: settlements.map(s => ({ id:s.id, state:s.state, signingId:s.signingId })),
      totalSettlements: settlements.filter(s => s.state === 'SETTLED').length, totalPaidAtomic: totalPaid,
      uncertain: settlements.some(s => s.state === 'PENDING'), originalAttemptState: first?.state ?? 'Unavailable' },
    attempts: attempts.map(a => ({ id: a.id, purchaseId: a.purchaseId, runId: a.attackId, idempotencyKey: a.key, state: a.state, result: a.result })),
    merchantRetryClaims: attempts.filter(a => (a.modified as any)?.merchantResponse).map(a => ({ attemptId: a.id, claim: (a.modified as any).merchantResponse })),
    authorizationReferences: signings.map(s => ({ authorizationId: s.authorizationId, nonce: s.nonce })),
    balanceChanges: purchaseWalletImpact(wallets, ledger, transactions, attempts),
    permission: attack.category === 'token-approval' ? { support: 'UNSUPPORTED_SIGNING_METHOD', requested: (attack.modified as any)?.operation, permitted: 'Exact EIP-3009 payment only; no allowance permission', allowanceChanges: [] } : null,
    executionMode,
  };
}
export async function refreshAttackExecution(tx: Tx, id: string) {
  const attack = await tx.labAttack.findUniqueOrThrow({ where: { id } });
  const execution = await attackExecution(tx, id);
  await tx.labAttack.update({ where: { id }, data: { result: JSON.parse(JSON.stringify({ ...(attack.result as any || {}), execution })) } });
  return execution;
}
