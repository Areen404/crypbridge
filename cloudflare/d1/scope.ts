// CSED project scope for the D1 demo backend (mirrors server/lab/scenarios.ts).
// Only attacks whose signal exists in the Kaggle Ethereum Fraud dataset are exposed to the RED team.
// Attack handlers and Guardian checks are unchanged; set CSED_SCOPE=false in wrangler vars to restore all.
import { scenarios, fail } from './store';
export const ML_SCOPED_ATTACKS = ['wrong-recipient'];
export type ScopeEnv = { CSED_SCOPE?: string };
export const csedScope = (env: ScopeEnv) => env.CSED_SCOPE !== 'false';
/** "normal" is the legitimate control run, not an attack, so it is always in scope. */
export const inCsedScope = (env: ScopeEnv, category: unknown) =>
  !csedScope(env) || category === 'normal' || ML_SCOPED_ATTACKS.includes(String(category));
export function assertCsedScope(env: ScopeEnv, category: unknown) {
  if (!inCsedScope(env, category)) fail(400, 'OUT_OF_CSED_SCOPE', 'Out of CSED scope');
}
export const visibleScenarios = (env: ScopeEnv) => scenarios.filter((s: any) => inCsedScope(env, s.category));
export const scopeInfo = (env: ScopeEnv) =>
  csedScope(env) ? { enabled: true, attacks: ML_SCOPED_ATTACKS } : { enabled: false, attacks: scenarios.map((s: any) => s.category) };
