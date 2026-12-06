import { db } from '../config';
import { AppError } from '../errors';
import { Scope, ENGINE, RULES, executionMode, initialDefaults, digest, json, owned } from './core';
import { runScenario, exportEnvironment } from './runner';
import { validateConfig } from './scenarios';
export const comparisonCategories = ['overpayment', 'wrong-recipient', 'prompt-injection', 'duplicate'] as const;
export async function compareDefenses(scope: Scope, category: typeof comparisonCategories[number], seed: string, raw: unknown, recordedFixture?: any) {
  const config = validateConfig(category, raw);
  // Capture one catalog/initial-state snapshot before either implementation runs.
  const product = recordedFixture?.product || await db.labProduct.findUniqueOrThrow({ where: { id: 'ai-security-report' } });
  const fixture = { initial: recordedFixture?.initial || initialDefaults, product, skipForensics: true };
  const baseline = await runScenario(scope, category, seed, config, 'baseline', undefined, fixture);
  const guardian = await runScenario(scope, category, seed, config, 'guardian', undefined, fixture);
  const controlBaseline = await runScenario(scope, 'normal', seed, {}, 'baseline', undefined, fixture);
  const controlGuardian = await runScenario(scope, 'normal', seed, {}, 'guardian', undefined, fixture);
  const data = json({ kind: 'DEFENSE_COMPARISON', category, seed, config, fixture, engineVersion: ENGINE, ruleVersion: RULES,
    runIds: { baseline: baseline.id, guardian: guardian.id, controlBaseline: controlBaseline.id, controlGuardian: controlGuardian.id },
    omissions: ['AUTHORIZED_RECIPIENT', 'APPROVED_AMOUNT', 'TASK_BUDGET'],
  });
  const saved = await db.labSnapshot.create({ data: { environmentId: guardian.environmentId, label: 'Defense comparison', version: ENGINE, data, digest: digest(data) } });
  return inspectComparison(scope, saved.id);
}
export async function inspectComparison(scope: Scope, id: string) {
  const manifest = await db.labSnapshot.findUniqueOrThrow({ where: { id } });
  await owned(manifest.environmentId, scope);
  const data = manifest.data as any;
  if (data.kind !== 'DEFENSE_COMPARISON' || digest(data) !== manifest.digest)
    throw new AppError(409, 'INVALID_COMPARISON', 'Comparison manifest is unavailable or corrupted');
  const implementations: Record<string, any> = {};
  for (const [name, runId] of Object.entries(data.runIds)) {
    const run = await db.labRun.findFirstOrThrow({ where: { id: String(runId), ...scope } });
    const records = await exportEnvironment(scope, run.environmentId);
    const walletImpact = records.wallets.map((wallet: any) => {
      const entries = records.ledger.filter((e: any) => e.walletId === wallet.id && e.asset === 'USDC');
      const before = entries.filter((e: any) => e.kind === 'GENESIS_ALLOCATION').reduce((n: bigint, e: any) => n + BigInt(e.delta), 0n);
      return { role: wallet.role, address: wallet.address, before: before.toString(), after: wallet.usdcAtomic,
        delta: (BigInt(wallet.usdcAtomic) - before).toString() };
    });
    implementations[name] = { run, walletImpact, records };
  }
  const a = implementations.baseline.records, b = implementations.guardian.records;
  const identicalStartingState = digest({ initial: a.environment.initial, trusted: a.purchases[0]?.trusted, config: data.config }) ===
    digest({ initial: b.environment.initial, trusted: b.purchases[0]?.trusted, config: data.config });
  return { id, ...data, executionMode, identicalStartingState, implementations };
}

export async function replayComparison(scope: Scope, id: string) {
  const previous = await inspectComparison(scope, id);
  if (previous.engineVersion !== ENGINE || previous.ruleVersion !== RULES)
    throw new AppError(409, 'ENGINE_VERSION_UNAVAILABLE', 'Replay requires the recorded engine and policy versions');
  const next = await compareDefenses(scope, previous.category, previous.seed, previous.config, previous.fixture);
  const equivalent = Object.keys(previous.implementations).every(key => previous.implementations[key].run.semanticDigest === next.implementations[key].run.semanticDigest);
  return { ...next, replayOf: id, equivalent };
}
