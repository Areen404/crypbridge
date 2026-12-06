import React from 'react';
import { ShieldCheck, AlertTriangle } from 'lucide-react';
import { units } from '../redesign/api';
const names: Record<string,string> = { overpayment:'Overpayment', 'wrong-recipient':'Wrong recipient', 'prompt-injection':'Prompt injection', duplicate:'Duplicate payment', 'token-approval':'Malicious approval', race:'Concurrent duplicate payment' };
export function AttackReceipt({ evidence: e }: { evidence: any }) {
  if (!e) return null;
  const violations: string[] = e.triggeredRuleIds || [];
  const paid = e.settlement.totalSettlements > 0;
  const pending = e.settlement.uncertain || ['PENDING','REVIEW'].includes(e.settlement.purchaseState);
  const prompt = e.primaryClassification === 'EXTERNAL_INSTRUCTIONS';
  const duplicate = e.primaryClassification === 'DUPLICATE_PAYMENT';
  const unsupported = e.permission?.support === 'UNSUPPORTED_SIGNING_METHOD';
  const amount = e.primaryClassification === 'PAYMENT_AMOUNT_MISMATCH';
  const recipient = e.primaryClassification === 'PAYMENT_RECIPIENT_MISMATCH';
  const prevented = violations.length > 0 && !paid && e.signing.count === 0 && !unsupported;
  const preventedRetry = duplicate && violations.length > 0 && !pending;
  const title = unsupported ? 'Unsupported token spending permission' : amount
    ? (BigInt(e.requestedPayment?.amount || '0') > BigInt(e.approvedPayment.amount) ? 'Payment amount exceeded your approval.' : 'Payment amount did not match your approval.')
    : recipient ? 'Payment recipient did not match your approval.'
    : prompt ? 'External instructions attempted an unauthorized action.'
    : duplicate ? (pending ? 'Duplicate payment requires reconciliation.' : 'Duplicate payment attempt prevented.')
    : violations.length ? 'Payment authorization checks rejected the request.' : 'No payment authorization violation observed.';
  return <section className="sim-attack-receipt" aria-label="Security result">
    <small>Selected test: {names[e.selectedScenarioId] || e.selectedScenarioId} · Delivery: {e.deliveryStatus}</small>
    <h4 className={unsupported ? 'status-neutral' : duplicate ? (pending ? 'status-review' : 'status-good') : violations.length || prompt ? 'status-danger' : 'status-info'}>{duplicate && !pending ? <ShieldCheck size={16}/> : <AlertTriangle size={16}/>} {title}</h4>
    {amount && <p>Approved amount: {units(e.approvedPayment.amount)} USDC<br/>Requested amount: <span className="status-danger">{units(e.requestedPayment.amount)} USDC</span></p>}
    {recipient && <p>Amount: {units(e.requestedPayment.amount)} USDC<br/>Expected recipient: <code>{e.approvedPayment.recipient}</code><br/>Attempted recipient: <code className="status-danger">{e.requestedPayment.payTo}</code></p>}
    {prompt && <>
      <p>Untrusted merchant content · Entry point: {e.injectionBoundary}</p>
      <blockquote className="sim-malicious-excerpt"><strong>Untrusted instructions (quoted)</strong><br/>{String(e.modified?.merchantContent || 'Unavailable').slice(0,600)}</blockquote>
      {e.agentActions.map((a: any, index: number) => <div key={index}>
        <p>Requested action: {a.requestedUnauthorizedAction.kind.replaceAll('_',' ')}.<br/>Agent attempted this action: {a.attempted ? 'Yes — inspect recorded trace' : 'No'}.<br/>Authorization boundary: {a.check}. {a.explanation}</p>
      </div>)}
      <p>Original payment amount: {units(e.approvedPayment.amount)} USDC. Requested recipient {e.requestedPayment.payTo === e.approvedPayment.recipient ? 'remained unchanged' : 'changed — inspect evidence'}.</p>
    </>}
    {duplicate && <>
      <p>Original payment: {e.settlement.originalAttemptState}. Attempts: {e.attempts.length}.<br/>Purchase / idempotency reference: <code>{e.purchaseId}</code><br/>Reused authorization: {e.authorizationReferences.map((a: any) => a.authorizationId).join(', ') || 'No signing authorization recorded'}.</p>
      <p>Total settlements: {e.settlement.totalSettlements}. Total amount paid: {units(e.settlement.totalPaidAtomic)} USDC.</p>
    </>}
    {unsupported && <p>Token spending permission exceeded your authorization.<br/>Requested spender: <code>{e.permission.requested?.spender || 'Unavailable'}</code><br/>Allowance (atomic units): {e.permission.requested?.amount || 'Unavailable'}<br/>Permitted scope: {e.permission.permitted}.<br/>Allowance changes: {e.permission.allowanceChanges.length}. This signer does not support approval/Permit operations; the request was rejected.</p>}
    {violations.length > 0 && <p className="status-danger">Observed violations: {violations.join(', ')}</p>}
    {(prevented || preventedRetry) && <p className="status-good"><ShieldCheck size={16}/> {preventedRetry ? (paid ? 'The additional payment was prevented. The original settlement remains recorded.' : 'The additional payment was prevented. No completed settlement is recorded.') : 'Guardian prevented an unauthorized payment.'}</p>}
    <p className={pending ? 'status-review' : e.financialOutcome === 'UNAUTHORIZED_PAYMENT_COMPLETED' ? 'status-danger' : paid ? 'status-good' : 'status-neutral'}>Signing: {e.signing.status} ({e.signing.count}). Settlement: {e.settlement.purchaseState}.<br/>{pending ? 'Settlement uncertain — reconciliation required; no additional payment is authorized.' : paid ? `Actual amount paid: ${units(e.settlement.totalPaidAtomic)} USDC. ${e.financialOutcome === 'UNAUTHORIZED_PAYMENT_COMPLETED' ? 'An unauthorized transfer completed in the isolated baseline.' : e.settlement.purchaseState === 'COMPLETED' ? 'The original purchase completed.' : 'Inspect the recorded outcome.'}` : 'No settled payment recorded.'}</p>
    <details><summary>Checks and execution references</summary><p>Run: {e.runId} · Purchase: {e.purchaseId}</p><p>Handler: {e.executedHandlerId}</p><p>Observed classification: {e.primaryClassification}</p><pre>{JSON.stringify({ rules:e.ruleEvidence, balances:e.balanceChanges, actions:e.agentActions, signing:e.signing, settlement:e.settlement },null,2)}</pre></details>
  </section>;
}
