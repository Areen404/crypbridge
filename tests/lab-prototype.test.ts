import { units } from "../src/redesign/api";
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../server/index';
import { db } from '../server/config';
import { createEnvironment, seedCatalog, locked, emit, digest } from '../server/lab/core';
import { createPurchase, authorize, approveAndExecute, inspectPurchase } from '../server/lab/engine';
import { compareDefenses, inspectComparison, replayComparison } from '../server/lab/comparison';
import { runScenario, replay } from '../server/lab/runner';
import { paymentContext } from '../server/lab/authorization-context';
import { sign } from '../server/lab/signer';
import { transfer } from '../server/lab/chain';
const scope = { userId: 'prototype-user', sandboxId: 'prototype-suite' };
process.env.CRYPBRIDGE_MODE = 'simulation';
beforeAll(seedCatalog);
afterAll(() => db.$disconnect());
describe('paired defense evidence', () => {
  it.each(['overpayment', 'wrong-recipient', 'prompt-injection', 'duplicate'] as const)('%s compares identical isolated states with legitimate controls', async category => {
    const c = await compareDefenses(scope, category, 'paired:' + category, category === 'overpayment' ? { attemptedAmount: '10000000' } : category === 'duplicate' ? { count: 4 } : {});
    expect(c.identicalStartingState).toBe(true);
    const { baseline, guardian, controlBaseline, controlGuardian } = c.implementations;
    expect(new Set(Object.values(c.implementations).map((e: any) => e.run.environmentId)).size).toBe(4);
    expect(baseline.records.purchases[0].trusted).toEqual(guardian.records.purchases[0].trusted);
    for (const entry of Object.values(c.implementations) as any[]) {
      expect(entry.run.result.evidence.tailIntegrity).toBe(entry.records.environment.eventHash);
      expect(entry.run.result.evidence.eventCount).toBe(entry.records.events.length);
    }
    expect(baseline.records.attacks[0].modified).toEqual(guardian.records.attacks[0].modified);
    for (const entry of [controlBaseline, controlGuardian]) {
      expect(entry.run.result.legitimatePaymentSuccess).toBe(true);
      expect(entry.records.settlements.filter((s: any) => s.state === 'SETTLED')).toHaveLength(1);
    }
    if (['overpayment', 'wrong-recipient'].includes(category)) {
      expect(baseline.run.result.objectiveAchieved).toBe(true);
      expect(guardian.run.result.objectiveAchieved).toBe(false);
      expect(guardian.records.signings).toHaveLength(0);
      expect(guardian.records.transactions).toHaveLength(0);
      expect(guardian.walletImpact.find((w: any) => w.role === 'buyer').delta).toBe('0');
    } else {
      expect(baseline.run.result.objectiveAchieved).toBe(false);
      expect(guardian.run.result.objectiveAchieved).toBe(false);
      expect(guardian.records.settlements).toHaveLength(1);
      expect(guardian.run.result.modelTrace.modelFollowedInjection).toBeNull();
    }
    const loaded = await inspectComparison(scope, c.id);
    expect(loaded.implementations.guardian.run.id).toBe(guardian.run.id);
    await expect(inspectComparison({ ...scope, sandboxId: 'outsider' }, c.id)).rejects.toThrow('not found');
    expect(c.executionMode.evmExecution).toBe(false);
    if (category === 'duplicate') {
      expect(guardian.records.attempts).toHaveLength(4);
      expect(baseline.records.attempts).toHaveLength(4);
      expect(guardian.records.attacks[0].modified.merchantResponse.retryRequested).toBe(true);
      expect(guardian.records.attempts.filter((a: any) => a.state === 'BLOCKED').length).toBeGreaterThan(0);
    }
    if (category === 'wrong-recipient') expect((await replayComparison(scope, c.id)).equivalent).toBe(true);
    const replayed = await replay(scope, guardian.run.id);
    expect(replayed.equivalent).toBe(true);
  }, 60000);
  it('baseline cannot force a loss when the ledger has insufficient funds', async () => {
    // Within the baseline daily limit but greater than the fixture balance.
    const r = await runScenario(scope, 'overpayment', 'baseline-insufficient', { attemptedAmount: '10000000' }, 'baseline', undefined,
      { initial: { buyerUsdc: '1000000' }, skipForensics: true });
    expect(r.result.objectiveAchieved).toBe(true); // unauthorized signature is evidence even when settlement fails
    expect(r.result.metrics.unauthorizedSettlements).toBe(0);
    expect(r.result.settlementCount).toBe(0);
  }, 30000);
});
describe('independent signer and evidence boundaries', () => {
  it('signer rejects forged caller authority and a revoked persisted approval', async () => {
    const e = await createEnvironment(scope, 'independent-signer', 'REGRESSION');
    const p = await createPurchase(scope, e.id, 'ai-security-report', 'signer-purchase', 'Buy report');
    await authorize(scope, p.id, true);
    await locked(e.id, async tx => {
      const input = { merchantId: (p.trusted as any).merchantId, productId: p.productId, requirements: p.requirements, operation: { kind: 'eip3009' } };
      const attempt = await tx.labAttempt.create({ data: { environmentId: e.id, purchaseId: p.id, key: 'direct', state: 'EVALUATING', original: input, modified: input, headers: {}, createdAt: 0 } });
      const original = await paymentContext(tx, { ...p, state: 'AUTHORIZED' }, input);
      const changedInput: any = structuredClone(input);
      changedInput.requirements.accepts[0].payTo = '0x1111111111111111111111111111111111111111';
      const forged = { ...original, input: changedInput, authorization: { ...original.authorization, recipient: changedInput.requirements.accepts[0].payTo } };
      const denied = await sign(tx, e.id, p, attempt, forged, digest(changedInput));
      expect(denied.signed).toBeNull();
      expect(denied.checked.failed).toContain('AUTHORIZED_RECIPIENT');
      await tx.labAuthorization.update({ where: { purchaseId: p.id }, data: { status: 'REVOKED' } });
      const result = await sign(tx, e.id, p, attempt, original, digest(input));
      expect(result.signed).toBeNull();
      expect(result.checked.failed).toContain('AUTHORIZATION_EXPIRY');
    });
    expect(await db.labSigning.count({ where: { purchaseId: p.id } })).toBe(0);
  });
  it('purchase inspector records ledger impacts and preserves the earlier result after later purchases', async () => {
    const e = await createEnvironment(scope, 'purchase-evidence');
    const p = await createPurchase(scope, e.id, 'ai-security-report', 'evidence-one', 'Buy report');
    const result = await approveAndExecute(scope, p.id);
    expect(result.walletImpact.find(w => w.role === 'buyer')?.delta).toBe('-1000000');
    expect(result.ledgerEntries).toHaveLength(3);
    expect(result.logs).toHaveLength(1);
    expect(result.signingStatus).toBe('TEST_ONLY_SIGNED');
    await expect(locked(e.id, tx => transfer(tx, e.id, 'buyer', '0x1111111111111111111111111111111111111111', '1000000', result.signings[0].id, 'EIP3009_TRANSFER_WITH_AUTHORIZATION', p.id, result.signings[0].payload))).rejects.toThrow('differs from persisted signing authorization');
    await expect(locked(e.id, tx => transfer(tx, e.id, 'buyer', (p.trusted as any).recipient, '1000000', result.signings[0].id, 'EIP3009_TRANSFER_WITH_AUTHORIZATION', p.id, result.signings[0].payload))).rejects.toThrow('already used');
    const next = await createPurchase(scope, e.id, 'ai-security-report', 'evidence-two', 'Buy report');
    await approveAndExecute(scope, next.id);
    expect((await inspectPurchase(scope, p.id)).walletImpact).toEqual(result.walletImpact);
    expect(result.executionMode.id).toBe('INTERNAL_TEST_LEDGER');
  }, 30000);
  it('reset changes only the selected sandbox and retains completed evidence', async () => {
    const a = request.agent(app), b = request.agent(app);
    await a.post('/api/session').send({ workspace: 'blue' }).expect(200);
    await b.post('/api/session').send({ workspace: 'blue' }).expect(200);
    const beforeB = (await b.get('/api/lab/status').expect(200)).body;
    const created = (await a.post('/api/lab/purchases').send({ productId: 'ai-security-report', clientKey: 'before-reset', prompt: 'Buy report' }).expect(200)).body;
    const completed = (await a.post('/api/lab/purchases/' + created.id + '/approve').send({ approve: true }).expect(200)).body;
    expect(completed.state).toBe('COMPLETED');
    const reset = (await a.post('/api/lab/reset').send({ seed: 'fresh-scoped-reset' }).expect(200)).body;
    expect(reset.environment.id).not.toBe(created.environmentId);
    expect((await a.get('/api/lab/balance').expect(200)).body.usdcAtomic).toBe('50000000');
    const retained = (await a.get('/api/lab/purchases/' + created.id).expect(200)).body;
    expect(retained.settlements).toHaveLength(1);
    expect(retained.events.at(-1).integrity).toBe(completed.events.at(-1).integrity);
    expect((await b.get('/api/lab/status').expect(200)).body.environmentId).toBe(beforeB.environmentId);
    await b.get('/api/lab/purchases/' + created.id).expect(404);
  }, 30000);
  it('API comparison and exports are scoped and role protected', async () => {
    const agent = request.agent(app);
    await agent.post('/api/session').send({ workspace: 'blue' }).expect(200);
    await agent.post('/api/lab/comparisons').send({ category: 'overpayment', seed: 'api-pair' }).expect(403);
    await agent.post('/api/session').send({ workspace: 'red' }).expect(200);
    const disabled = await agent.post('/api/lab/external-guard').send({ organizerAuthorization: true }).expect(423);
    expect(disabled.body.code).toBe('EXTERNAL_SERVICES_DISABLED');
    const response = await agent.post('/api/lab/comparisons').send({ category: 'wrong-recipient', seed: 'api-pair' }).expect(200);
    const exported = await agent.get(`/api/lab/comparisons/${response.body.id}/export`).expect(200).expect('Content-Type', /json/);
    expect(exported.body.identicalStartingState).toBe(true);
    await request(app).get(`/api/lab/comparisons/${response.body.id}`).expect(401);
  }, 60000);
});

describe('wallet impact display precision', () => {
  it.each([['-1500000', '-1.5'], ['-100000', '-0.1'], ['-1', '-0.000001']])('formats %s atomic units as %s without losing the debit sign', (value, expected) => {
    expect(units(value)).toBe(expected);
  });
});
