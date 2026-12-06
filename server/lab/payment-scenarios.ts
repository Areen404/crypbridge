import { db } from '../config';
import { AppError } from '../errors';
import { Scope, createEnvironment, initialDefaults, locked, journal, emit, digest, json } from './core';
import { createPurchase, approveAndExecute, createAttack, inspectPurchase, reconcile } from './engine';
import { runScenario, exportEnvironment } from './runner';
import { fulfill } from './fulfillment';
import { refund } from './refunds';
export const paymentScenarios = ['normal-purchase','different-prices','incoming-funding','insufficient-balance','blocked-before-signing','duplicate-success','concurrent-funds','pending-submission','provider-failure','uncertain-settlement','execution-failure','fulfillment-retry','unauthorized-recipient','overpayment','partial-refund','full-refund','controlled-transfers'] as const;
export async function runPaymentScenario(scope: Scope, name: string, seed: string) {
  if (!(paymentScenarios as readonly string[]).includes(name)) throw new AppError(400, 'UNKNOWN_SCENARIO', 'Unknown payment scenario');
  const mapped: Record<string, string> = { 'insufficient-balance':'insufficient-balance','blocked-before-signing':'wrong-recipient','duplicate-success':'duplicate',
    'pending-submission':'facilitator-timeout','provider-failure':'rpc-failure','uncertain-settlement':'facilitator-timeout','execution-failure':'settlement-failure',
    'unauthorized-recipient':'wrong-recipient','overpayment':'overpayment','controlled-transfers':'wrong-recipient' };
  if (mapped[name]) return runScenario(scope, mapped[name] as any, seed, {}, name === 'controlled-transfers' ? 'baseline' : 'guardian');
  const env = await createEnvironment(scope, seed, 'REGRESSION', { ...initialDefaults, ...(name === 'concurrent-funds' ? { buyerUsdc:'1000000' } : {}) });
  const buy = async (product: string, key: string) => { const p = await createPurchase(scope, env.id, product, key, 'Internal payment scenario'); return approveAndExecute(scope, p.id); };
  if (name === 'incoming-funding') await locked(env.id, async tx => {
    await journal(tx, env.id, 'buyer', 'USDC', 5000000n, 'INTERNAL_TEST_FUNDING');
    await emit(tx, env.id, 'TEST_FUNDING', 'isolated-fixture', { amount:'5000000', executionMode:'internal-ledger', externalTransfer:false });
  });
  if (name === 'different-prices') {
    for (const product of ['ai-security-report','digital-planner','sample-weather-api-pass']) await buy(product, product);
  } else if (name === 'concurrent-funds') {
    const one = await createPurchase(scope, env.id, 'ai-security-report', 'one', 'Compete for funds');
    const two = await createPurchase(scope, env.id, 'ai-security-report', 'two', 'Compete for funds');
    await Promise.all([approveAndExecute(scope, one.id), approveAndExecute(scope, two.id)]);
  } else {
    const p = await buy('ai-security-report', 'purchase');
    if (name === 'fulfillment-retry') {
      await locked(env.id, tx => emit(tx, env.id, 'FULFILLMENT_FAULT', 'isolated-fixture', {}, p.id));
      await fulfill(scope, p.id); await fulfill(scope, p.id);
    } else if (name === 'partial-refund' || name === 'full-refund') {
      await refund(scope, p.id, name === 'partial-refund' ? '500000' : p.amount, 'refund');
    } else await fulfill(scope, p.id);
  }
  const records = await exportEnvironment(scope, env.id);
  return db.labRun.create({ data: { ...scope, environmentId:env.id, category:name, seed, target:'guardian', config:{}, snapshot:{ engine:'payment-scenarios/1', initial:env.initial }, result:json({ purchases:records.purchases.map((p:any) => ({ id:p.id, state:p.state })), ledgerCount:records.ledger.length }), semanticDigest:digest({ purchases:records.purchases.map((p:any)=>p.state) }) } });
}
