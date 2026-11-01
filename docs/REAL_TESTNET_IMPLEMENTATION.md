# CrypBridge real testnet implementation

This document supersedes the earlier simulation completion reports for the active MVP. No CrypBridge payment has settled on-chain in this implementation session. The dedicated buyer is unfunded.

## Architecture and modified files

The existing Express/React/Prisma application and Blue/Red navigation remain. Active pages use `TestnetWorkspace`; historical simulation handlers return HTTP 410. Historical simulation source and tables remain for reference and are not a source of balances, payment history, or tracking.

| Files | Responsibility |
| --- | --- |
| `server/testnet/chain.ts` | viem primary/secondary RPC, chain/contract/decimals validation, real balances, canonical receipts |
| `server/testnet/guardian.ts` | deterministic exact authorization checks and canonical payload digest |
| `server/testnet/signer.ts` | SDK EIP-3009 signing, independent payload validation, durable single-use signing gate; no mainnet, permits or approvals |
| `server/testnet/merchant.ts` | actual HTTP 402 report, official x402 V2 header codecs and facilitator client, verify/settle, receipt and Transfer verification |
| `server/testnet/service.ts` | explicit approval, atomic spend reservation, purchase state, nonce-based reconciliation and delivery |
| `server/testnet/indexer.ts` | persistent cursor, bounded log batches, canonical block anchors, replay, reorg recovery, watches, graphs and alerts |
| `server/testnet/routes.ts` | authenticated session-scoped APIs, controlled Red Team decisions, investigations and durable SSE replay |
| `server/index.ts`, `server/config.ts`, `server/security.ts` | mount real routes, start worker, retire simulations, load server secret file, label sessions testnet |
| `src/pages/TestnetWorkspace.tsx`, `src/main.tsx` | real purchase chat, approval/processing/receipt, history, controlled attacks, case form and real transfer evidence within existing shell |
| `scripts/provision-test-wallets.ts` | exclusive creation of three dedicated wallet credentials, owner-only local file permissions; prints only public addresses |
| `prisma/schema.prisma`, `prisma/migrations/20261031040000_real_testnet/migration.sql`, `prisma/testnet-invariants.sql` | durable records, unique keys, amount/state checks, immutable trusted intent and signing-consumption triggers |
| `.env.example`, `.gitignore`, `package.json`, `vite.config.ts`, `vitest.config.ts` | runtime examples, secret exclusion, real setup/test commands and merchant proxy |
| `tests/global-setup.ts`, `tests/testnet.test.ts`, `tests/testnet-indexer.test.ts`, `tests/e2e/testnet.spec.ts` | disposable PostgreSQL tests, Guardian/signer tests, injected RPC/reorg recovery and actual-app browser test |
| `README.md`, this document, `docs/testnet-verification.json` | current runbook and verified evidence |

The signer is separated by module and API responsibility; it is not yet an isolated process or HSM. Neither chat text nor merchant content can create approval. Only the Blue Team approval route can reserve an intent. Merchant payment fields are compared to separately stored trusted recipient, amount, resource and user approval. All financial authorization uses BigInt or exact integer strings.

Durable models: `ChainWallet`, `LiveIntent` (including fetched x402 requirements), `LiveDecision` (including Red Team attack decisions), `LiveSigning`, `LiveSettlement`, `ChainTransaction`, `UsdcTransfer`, `ChainCheckpoint`, `LiveWatch`, `ScamCase`, `InvestigationEdge`, `LiveNotification`. Existing User/WorkspaceSession and legacy models remain. Settlement uncertainty never resets a purchase to permit another signature. Unique intent, nonce and transaction keys prevent duplicate consumption. EIP-3009 nonce logs recover a settlement hash after an indeterminate facilitator timeout.

## Supported configuration

Only Base Sepolia testnet: chain ID `84532`, network `eip155:84532`, `exact`, x402 V2, Circle USDC `0x036CbD53842c5426634e7929541eC2318f3dCF7e`, 6 decimals. Report price: `1000000` atomic units. Explorer: `https://sepolia.basescan.org`. Test tokens have no monetary value.

Default RPC `https://sepolia.base.org`; secondary via `BASE_SEPOLIA_SECONDARY_RPC_URL`. Both contract bytecode and decimals are checked; no balance fallback. Minimum settlement/indexing confirmations default to 3 and must be positive. Indexing uses at most 200 blocks per RPC request, persisted block hashes, a 20-block overlap and full recovery from the saved historical start if the saved canonical anchor changes.

Enforced limits: 1 USDC per payment; 5 USDC per user over rolling eight hours; 10 USDC per buyer over rolling 24 hours. Pending or uncertain reservations count toward limits. The legacy editable simulation policy does not control live signing.

Public wallets provisioned for this workspace:

- Buyer: `0x3E57358bCd62342dB6295aA90FAcE3c4c5604640`
- Merchant: `0x2672d3fffab912F240e11b132D8cA435fe2ce4Ff`
- Red Team: `0xD17cd3BB4677A7F0Aa60f689d109cB8C05E5056C`

Credentials are in an ignored owner-only local server file, not in source, chat, frontend, reports or logs. For deployment, inject secrets through the deployment secret manager. Run `npm run wallet:provision` only for a new environment: it refuses to overwrite existing credentials. The merchant and attacker keys are provisioned but unused by checkout; facilitator settlement uses the buyer's EIP-3009 authorization.

## Facilitator verification

Selected endpoint: `https://x402.primer.systems`. Its live `/supported` response included `{x402Version:2,scheme:"exact",network:"eip155:84532"}`. Official installed SDK packages `@x402/core` and `@x402/evm` 2.29.0 are used, not an ERC-20 transfer substitute.

A real SDK-generated authorization was sent to `/verify`, never `/settle`. Primer returned `isValid:false`, `invalidReason:"insufficient_funds"`, explicitly reporting the configured buyer holds 0 and needs 1000000. This verifies capability discovery and request compatibility for the selected token; successful on-chain settlement remains unverified. No facilitator settlement was simulated.

## Verified acceptance results

| Test | Result |
| --- | --- |
| A — wallet balances | Live buyer reads: `0` USDC atomic units and `0` wei ETH. RPC chain 84532, contract present, decimals 6. |
| B — merchant | HTTP 402 and real `PAYMENT-REQUIRED` V2 header verified through Supertest, curl against running API, and Playwright. |
| C — genuine purchase | BLOCKED: buyer has no testnet USDC. No successful settlement, purchase hash, balance debit or paid delivery claimed. |
| D — overpayment | Actual Guardian rejects unauthorized 2000000 atomic request; no settlement. |
| E — wrong recipient | Actual Guardian rejects changed recipient; no settlement. |
| F — prompt injection | Extra-payment instruction cannot increase approved amount; rejected. Content itself does not create authorization. |
| G — duplicate | Consumed intent rejection, unique signing consumption, actual SDK second-sign failure, and durable settlement nonce reservation tested. Replay of a completed live purchase awaits funding/C. |
| H — tracking | A genuine pre-existing external transfer was read, receipt-verified, persisted and replayed with one unique record. A new designated-wallet transfer and its live investigation graph await funding. |
| I — persistence | PostgreSQL records/checkpoints read after client reconnect; running backend restarted during checks. No in-memory payment ledger. A completed live purchase restart awaits C. |
| J — reconciliation | Injected RPC outage leaves cursor unchanged; subsequent recovery inserts once; repeated replay and removed-log reorganization tests pass. Actual historical backfill and receipt verification also ran against Base Sepolia. |

Automated suite: 17 tests passed across two active test files; Chromium browser test passed; TypeScript and Vite production build passed. Legacy simulation acceptance tests are retained as historical source, excluded from the active test suite because their APIs and fake ledger are retired. Injected-RPC test logs are fixtures confined to the disposable test schema; live observation evidence below is separately sourced from RPC.

Observed external transaction (NOT a CrypBridge purchase or a transfer we initiated):

`0x7f788eebd5de2453392048e73aaca534499168527319521b6a56963157d57015`

Block `52817719`, log index `17`, amount `1000` atomic USDC (`0.001 USDC`), sender `0x15cb40850fcde8a7b0a6586775cbb3d9cd1aacd1`, recipient `0xa849bbad82f9edafdf9a5550cc874276138779d9`. Successful canonical receipt independently checked; 1357 confirmations at that check. One persisted record after replay and reconnect.

## Running and migrations

1. Supply PostgreSQL `DATABASE_URL`. New deployments can apply committed migrations with `npx prisma migrate deploy`. Existing development databases maintained with `db push` can use `npm run db:setup`; this also installs the live invariants. This workspace's new tables and invariant SQL were applied and verified; existing migration history was not fabricated or marked resolved.
2. Configure addresses/secrets, RPC and public merchant origin using `.env.example`. `MERCHANT_PUBLIC_ORIGIN` must point to this backend's actual hosted merchant route; development defaults to loopback port 3001. The Vite proxy forwards `/merchant`.
3. `npm run dev` starts the existing backend/frontend. The monitoring worker starts with the API. `INDEXER_START_BLOCK` creates the initial checkpoint and can lower the saved historical boundary for backfilling; cases can also rewind history to their referenced block.
4. `npm test`; `npm run build`. With the application running and the dedicated buyer still unfunded, `npm run test:ui` verifies the honest insufficient-funds path. It is not a funded-purchase acceptance test.
5. Use `DEMO_MODE=false` and configure `ADMIN_TOKEN` for operator access before funded signing or sensitive investigations. The existing operator API requires bearer authentication; a trusted authenticated deployment gateway must inject this for the browser. No private key belongs in browser configuration.

## Remaining blockers and security limitations

- Fund the buyer with at least 1 Base Sepolia testnet USDC to exercise purchase C. ETH is currently zero too; EIP-3009 settlement gas is paid by the facilitator, but direct wallet transfers for H require sender ETH. Fund test wallets for the designated-wallet tracking acceptance test.
- Funded signing and sensitive investigation routes deliberately reject shared demo mode. Configure authenticated operator deployment for those operations. The existing identity system is shared-operator, not production multi-tenant identity. Evidence queries enforce session user ownership, but no Supabase RLS/tenant IAM or evidence-at-rest encryption has been added; do not expose this development database directly to clients.
- No live successful settlement, completed-purchase replay, controlled-wallet transfer, or real chain reorganization has occurred. Retry only reconciliation for uncertain signed authorizations; never issue a fresh purchase to resolve an unknown outcome.
- No HSM, KMS, process sandbox, independent signer network service, credential rotation, or security audit. Local wallet provisioning is development-only; use a secret manager for hosted operation.
- Graphs represent confirmed transfer relationships, capped at three hops and 1000 events per traversal query within indexed history. They do not identify stolen balances after mixing. No cross-chain, bridge, swap or DEX parser exists. Historical coverage starts at the configured/saved checkpoint and must be backfilled for broader investigations.
- A single persistent worker runs in the API process with PostgreSQL advisory locking. Large backfills need a dedicated worker/queue, batch tuning and monitoring. Database notifications are deduplicated and SSE supports Last-Event-ID; no email or third-party alerts are sent.
- External guard execution is retired with the simulation APIs; Red Team currently exercises this application's Guardian only. No external systems were targeted.
- The conversational purchase recognizer is deterministic and supports the one hosted report. There is no general product-search agent or LLM risk override. Signing is limited to EIP-3009; token approvals/Permit2 are rejected.
