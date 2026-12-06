# CrypBridge — working Cloudflare D1 Free demo

## Current deployment

- **Website:** https://crypbridge.pages.dev
- **API Worker:** https://crypbridge-api.x402-red-blue.workers.dev
- Pages project: `crypbridge`; Worker: `crypbridge-api`.
- D1 database: **`crypbridge-demo`**.
- Active execution mode: **simulation / internal test ledger**. No real cryptocurrency, RPC submission, paid infrastructure or external PostgreSQL is used by the hosted demo.

`DATABASE_UNAVAILABLE` has been fixed by deploying a separate D1-backed mock backend. Hosted `/api/session` and purchases now return 200. The original PostgreSQL schema, migrations and application data were not converted, dropped or overwritten. The original Node backend remains available in the repository and its tests pass.

## Architecture

Browser → Cloudflare Pages static frontend and same-origin Pages Function → `API` service binding → `crypbridge-api` → D1.

SQLite Durable Object `Coordinator` provides durable rate limiting, scoped authenticated WebSocket notifications, and delayed custodial-transfer alarms. D1 is the authoritative persistent store. Worker globals contain code/constants only; session, chat, wallet, purchase, approval, receipt, evidence and tracking state live in D1.

Resources deployed: Pages, Free-compatible Workers, D1 and SQLite Durable Objects. No paid plan/subscription, external database, Hyperdrive, custom domain or real signing service was provisioned. Ordinary Free-plan quotas still apply; this is a temporary demonstration, not a production financial service.

## Persistent demo data

D1 migrations are isolated under `cloudflare/d1/migrations/`:

1. `0001_demo.sql`: catalog, environment state, hashed sessions/sandbox credentials, atomic revision guard, immutable approvals/payments, entitlements, append-only ledger/evidence, normalized wallet balances and payment-binding triggers.
2. `0002_scenarios.sql`: persisted scenario definitions.
3. `0003_workspace_checkpoints.sql`: current-environment pointer and immutable read-only checkpoints.
4. `0004_strict_payment_binding.sql`: independent payment-to-approval checks for all protected environments; resource entitlement requires matching payment, recipient, amount, asset, network and resource.
5. `0005_daily_budget.sql`: database-level daily spending bound for normal environments.

Seeded **36 existing product samples** and **five attack definitions**. Each session sandbox receives its own controlled wallets and recorded 50-USDC test allocation. Products reuse the existing catalog's reports/guides, templates, artwork/source files, course lessons, API examples and dataset. No paid-resource body is exposed in public catalog/history responses.

The temporary D1 store starts fresh; it does not silently import the original PostgreSQL user's history. Existing local PostgreSQL histories remain untouched. All records created on the hosted D1 demo persist across refreshes and Worker/Pages redeployments.

## Financial and concurrency safeguards

D1 does **not** run Prisma interactive PostgreSQL transactions or emulate advisory locks. The separate demo engine uses:

- An owned environment document with a monotonically increasing revision.
- A pure state transition based on the current document. Concurrent updates retry against a fresh authoritative read.
- **One atomic `D1.batch()`** containing the revision-conditional update, a CHECK-enforced compare-and-swap guard, ledger/wallet updates, immutable approval/payment/entitlement inserts and append-only event inserts. Any failed guard or constraint rolls back the entire batch.
- D1 primary-session reads (`first-primary`) and scoped environment lookups.
- Unique payment-per-purchase and entitlement-per-payment keys, idempotent client keys and deterministic refusal of repeat settlement.
- SQLite triggers that reject approval/payment/evidence/ledger rewriting and reject protected payments inconsistent with the independently persisted approval.
- Integer atomic USDC units, six decimals, bounded integer inputs and nonnegative normalized wallet balances. Available balance equals ledger balance: demo settlement is synchronous, so there are no artificial pending reservations.
- A 50-USDC normal daily purchase budget. Adding test funds does not silently raise that authorization limit. A reset creates a new environment while retaining prior records.
- Serialized cumulative refund accounting through the same revision guard; full refunds revoke resource access while the original confirmed payment remains recorded.

Only explicitly isolated BASELINE environments may record intentionally unauthorized transfers for the negative-control/tracking demo. Such transfers cannot grant merchant resource access. No normal shopping wallet or another user's sandbox is modified by a baseline run.

Mock authorization references are **not EIP-712 signatures**. No public transaction hashes, gas consumption or EVM blocks are invented. Receipts/inspectors label D1 internal execution and mock authority accordingly.

## Working demo workflows

- Server-generated, hashed, expiring session tokens; opaque sandbox identity; Secure/HttpOnly/SameSite=Strict cookies. Blue/Red workspace roles and exact same-origin validation remain enforced.
- Blue Team catalog search, suggestions, product selection, payment-method selection, explicit approval, Guardian evaluation, receipt/evidence and persistent chat history.
- Product-specific authenticated resource pages, native file downloads and authenticated API sample endpoints; unpaid and other-sandbox access is rejected.
- Wallet overview, ledger activity, manual Add USDC and total test-balance editing with persistent adjustment entries.
- Red Team draft/arm/cancel, single active scenario replacement and atomic one-purchase consumption.
- All five advertised scenarios: overpayment, wrong recipient, prompt injection, duplicate payment and malicious approval. They retain distinct classifications, explanations and receipts.
- Isolated Run Test, five-case suite, semantic-result replay and Guardian/baseline/control comparison.
- Blue Team mock purchase reports and payment-filtered tracking evidence.
- Direct fund-flow graphs from recorded transfers; no completed edge for a blocked purchase.
- Blue Team setup with live logs and a 15-second actual internal custodial deposit; Red Team's existing 10-second scenario; durable alarms work without a live browser. The resulting hold is an internal simulated exchange decision. No institution is contacted and no real funds are frozen.
- Persisted SSE event replay, authenticated scoped WebSocket refresh notifications, receipt reload and nested SPA routes.
- Reset forks a fresh shopping environment without deleting earlier histories. Checkpoints are saved as immutable read-only evidence.
- Authenticated mock merchant endpoint `/api/lab/merchant/:productId` (also `/mock/merchant/:productId`) returns a 402 internal payment requirement, or the correct resource for an owned, settled internal demo receipt. It never signs or charges on the strength of untrusted HTTP headers. Public x402 settlement is not advertised.

## Verification against the real hosted site

### Passed

- Live Pages → Worker service binding, `/api/runtime`, `/api/session` for both teams and `/api/lab/status` return 200. `/healthz` reports D1 connected.
- Five-scenario live HTTP verifier: all five outcomes are correct, distinct classifications persist, blocked cases have zero signatures/settlements/charges, prompt injection and duplicate complete the original purchase once, replay approval does not charge twice, and another sandbox cannot read the purchase.
- **Five hosted Playwright attack tests passed**, including browser receipts and receipt persistence after reload. Prompt injection remains escaped/untrusted; no unauthorized extra tool call occurs.
- **Nine additional distinct hosted browser checks passed**: public static/nested routes, functional backend session/status acceptance, purchase/resource refresh, desktop/mobile product artwork, all local category images, mock purchase report/tracking, 10-second scam response, 15-second tracking and wallet editing. One combined run had eight passes and a wallet test timeout because the shared test IP exhausted the existing quota; the isolated wallet rerun passed. These are 14 distinct browser checks total, not 14 simultaneous unlimited requests.
- Hosted concurrency verifier: exactly one of two purchases competing for one USDC settles; five duplicate approvals leave one settlement; concurrent refunds cannot exceed the paid amount; full refund denies resource access.
- Direct SQL safeguard audit rejected rewriting an approval, rewriting a ledger row, bypassing the CAS guard and inserting a mismatched payment. Counts showed 36 catalog products, five scenarios, no leaked CAS guards and no negative normalized balances.
- Authenticated WebSocket upgrade and actual refresh message delivered on a wallet mutation.
- Durable alarm verifier: without polling, exactly one 7.25-USDC transfer reached the custodial wallet after the configured deadline; shopping balance stayed unchanged.
- Isolated Run Test, equivalent semantic replay, and Guardian-versus-baseline comparison verified through the public API.
- `npm test`: **127 original backend tests passed** across nine files against disposable PostgreSQL schemas, demonstrating that the preserved backend still works.
- `npm run build` and `npm run cf:typecheck`: passed.

Further current verification artifacts/results are appended below after completion. No successful outcome is inferred from a build alone.

### Earlier failures and fixes

The original deployment's 503 was a missing PostgreSQL connection. The earlier full backend remains preserved, but the public Worker now uses D1 and requires no PostgreSQL secret. Early hosted UI checks exposed a team-switch initialization race; catalog API calls now await the appropriate server workspace session. A resource-page assertion also exposed multiple preformatted blocks on API pass pages; endpoint instructions now use a code element, leaving the actual delivered-content block unambiguous. Initial test runs interrupted by user steering are not counted as passes.

## Remaining limitations

- This is an explicitly separate **D1 demo engine**, not a claim that all original Prisma/PostgreSQL workflows are transaction-compatible with D1.
- Public-testnet signing/x402 facilitation, real refunds, real exchange reporting, recovery and universal cross-chain tracking are unavailable by design.
- Advanced optional PostgreSQL-only fault scenarios, external guard adapters and original legacy assessment/PDF endpoints are not implemented in the D1 backend. Unsupported requests return an explicit capability error; they do not fabricate an overpayment result. The five advertised primary attacks are functional.
- D1 checkpoints are read-only. Restoring financial history in place is intentionally disabled; resetting forks a new environment and preserves previous evidence instead.
- Replay compares meaningful financial outcomes/metrics, not identical generated IDs or cryptographic proofs. D1 uses mock approval references, not the original engine's test-key ECDSA implementation.
- Resource packs/courses/API passes are meaningful internal samples, not commercial subscriptions. Automatic evidence is compiled deterministically from records, not generated by an unconfigured AI provider.
- Environment state is bounded to approximately 1.6 MB; a full temporary environment rejects new writes explicitly rather than deleting evidence. Normal rate limiting remains 180 API calls/minute per source IP, and Free D1/Workers/DO quotas apply. SSE only replays persisted data; it does not create financial outcomes.
- Original PostgreSQL histories are not shown as if they were D1 records. They remain in their original database.

## Changed files and bindings

- `cloudflare/d1/{worker,store,domain,tracking,runs}.ts`: separate Free D1 backend and native event/WS/DO handling.
- `cloudflare/d1/migrations/*.sql`: additive SQLite demo schema and independent invariants.
- `wrangler.worker.jsonc`: main `cloudflare/d1/worker.ts`, `DEMO_DB` binding to `crypbridge-demo`, existing `COORDINATOR`, explicit simulation mode and `DEMO_STORAGE=d1`.
- `wrangler.jsonc`, `cloudflare/pages.ts`: existing Pages assets and same-origin `API → crypbridge-api` service binding.
- `scripts/cloudflare/seed-d1.ts`: existing catalog and scenario seed generation, using idempotent upserts.
- `scripts/cloudflare/verify-d1*.mjs`, `audit-d1.mjs`, `probe-live.mjs`: real hosted verification and artifacts.
- `scripts/cloudflare/run.mjs`, `package.json`: repeatable deployment/migration/seed commands. The D1 deployment path never uploads or requires a PostgreSQL URL.
- `src/redesign/api.ts`: waits for the selected workspace session before catalog operations.
- `src/simulation/{Inspector,ResourcePage,SimulationPages}.tsx`: accurate D1 authority/checkpoint labels, read-only snapshot support and accessible sample endpoint instructions. The existing white/blue layout and navigation remain.
- The original `prisma/schema.prisma` and PostgreSQL migrations were not edited by this D1 task.

Credentials are used only from the existing server-side Replit secrets. Cloudflare token/account credentials are not runtime frontend settings. No database or deployment secret is bundled into public assets.

## Deploy, seed, verify and rollback

```sh
npm run cf:d1:migrate
npm run cf:d1:seed
npm run cf:typecheck
npm run deploy:worker
npm run deploy:pages
# Both existing projects:
npm run deploy:cloudflare

node scripts/cloudflare/verify-d1.mjs
node scripts/cloudflare/verify-d1-concurrency.mjs
node scripts/cloudflare/audit-d1.mjs
node scripts/cloudflare/verify-d1-coordination.mjs
node scripts/cloudflare/verify-d1-catalog.mjs
node scripts/cloudflare/probe-live.mjs
UI_BASE_URL=https://crypbridge.pages.dev npx playwright test tests/e2e/cloudflare-public.spec.ts tests/e2e/d1-hosted.spec.ts
```

Wrangler runs under Node 22 through the credential-redacting wrapper. D1 migrations and seeding are administrative commands, not per-request schema changes. Repeating deployment updates `crypbridge-api` / `crypbridge` rather than creating duplicates.

List and roll back Worker versions with:

```sh
npx -y node@22 node_modules/wrangler/bin/wrangler.js deployments list --config wrangler.worker.jsonc
npx -y node@22 node_modules/wrangler/bin/wrangler.js rollback VERSION_ID --config wrangler.worker.jsonc
npx -y node@22 node_modules/wrangler/bin/wrangler.js pages deployment list --project-name crypbridge
```

Use the Pages dashboard's prior successful production deployment for a frontend rollback. Prefer a compatible D1-backed Worker version; rolling back to the old PostgreSQL Worker without its database configuration reintroduces 503. Application rollback does not reset D1 financial records. Do not delete/reset either database to roll back code.

### Completed final verification

The hosted catalog verifier purchased **all 36 catalog items** in isolated owned demo environments. Every item settled, resolved its own resource ID and format, delivered nonempty product-specific content and downloaded the matching native file. All three API passes also returned their authenticated sample response. Result: `artifacts/cloudflare/d1-catalog-delivery.json`.

Hosted proof artifacts: `d1-five-scenarios.json`, `d1-concurrency.json`, `d1-safeguard-audit.json`, `d1-coordination.json`, `d1-catalog-delivery.json` and `live-probe.json` in `artifacts/cloudflare/`. Session cookies were verified Secure, HttpOnly and SameSite=Strict; no cookie token values are included in reports. The full catalog run respected the existing quota rather than disabling it.

The final hosted safeguard check additionally passed rejection of wrong-network purchase fields and wrong-token approval overrides before any charge, the mock merchant's unpaid 402 and paid resource delivery, immutable read-only checkpoint creation, and reset preserving the prior paid purchase, its settlement and resource access. Result: `artifacts/cloudflare/d1-final-safeguards.json`.

The final asset scan found no configured deployment/database secret values in the 69 built frontend files. `artifacts/cloudflare/deployment-status.json` records the live D1/DO bindings and verified Pages service binding without credential values. No `CLOUDFLARE_DATABASE_URL` is required by this D1 deployment.

Final release references: Worker version `ae460485-ca3e-46c5-b77d-5bfb40050332`; last Pages build preview `https://fc5da576.crypbridge.pages.dev`, served on the stable production URL https://crypbridge.pages.dev. Roll back to a D1-compatible version when retaining the current database bindings.
