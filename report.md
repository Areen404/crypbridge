# CrypBridge delivery and payment upgrade

## Root cause

The internal catalog's x402 resource descriptor uses `https://merchant.simulation.invalid/resources/...`. That domain deliberately cannot resolve. It is payment-protocol fixture metadata, not a deliverable URL. Navigating a receipt to it cannot deliver purchased content. Catalog identity alone also does not prove payment or ownership.

The delivery path now uses the persisted purchase ID: chat receipt or purchase history → `/blue-team/resource?id=...` → authenticated `/api/lab/purchases/:id/access` → owned environment, confirmed matching settlement and transaction → entitlement → trusted product-specific content. Downloads use `/api/lab/purchases/:id/resource?download=1`. Merchant URLs never become automatic redirects. Navigation occurs synchronously in the current tab, with no delayed popup.

## Implemented functionality

- Additive entitlement/refund tables and execution-mode fields preserve existing history. Settlement grants one entitlement in the same database transaction; lazy entitlement creation supports historical purchases. Payment remains completed when fulfillment fails. Retry uses the fulfillment endpoint and never signs or settles another payment.
- Session and workspace ownership checks protect access, sample endpoints and downloads. Unpaid access is rejected. Responses are private/no-store, downloads have native MIME types and attachment filenames, and text-safe rendering prevents merchant HTML execution.
- All 36 visible catalog products have distinct sample fulfillment: readable guides/reports, CSV templates and datasets, SVG/CSS/HTML/JSON asset sources, course lessons/exercises, and session-authenticated API sample usage. API examples return fixed sample data, not external subscription services.
- Wallet overview exposes address/copy, persistent ledger balance, reservations, available funds, incoming/outgoing entries, purchase counts and refresh time. Available USDC is ledger balance minus pending reservations. Integer atomic units, six decimals and environment-level database locking serialize spending and refunds.
- Purchase inspectors separate payment, entitlement and refund status and expose authorization, Guardian rules, settlement, timestamps, internal entries and evidence. Payments, Purchases and Tracking expose evidence.
- Internal testing controls create separate environments under the requesting session and run real transitions for normal/multiple purchases, funding, insufficient funds, blocked/duplicate/concurrent attempts, pending/failure/uncertain outcomes, fulfillment retry, recipient/amount violations, refunds and controlled transfers. Internal provider/execution failures are fault-injection tests, not evidence of EVM execution.
- Refunds reference the original settlement, require explicit owning-workspace operator authorization, serialize cumulative totals and reject excess. Full refunds revoke entitlement; partial refunds retain it. Original payment remains completed. This authority model is internal testing only.
- Tracking filters recorded successful movements by payment, displays directed wallet edges, amounts, timestamps and expandable evidence. Pending and blocked attempts have textual states without completed edges. Relationships do not establish address ownership or criminal involvement.
- White/blue navigation and semantic status colors are retained. Corrected the remaining sidebar network label to say Internal test ledger in internal mode. Resource reload/retry clears previous content before fetching, avoiding stale delivered-content displays on an error.

## Networks, assets and execution modes

- **Internal test ledger**: operational persistent USDC ledger, six decimals; internal exact payments. Historical simulation fields (virtual blocks, gas, confirmations and logs) remain explicitly modeled compatibility evidence, not public blockchain facts. Internal references never get public explorer links.
- **Local EVM**: explicit unavailable adapter; no verified local execution/payment scheme is installed.
- **Base Sepolia**, chain ID 84532: existing public-testnet implementation and USDC configuration (`0x036CbD53842c5426634e7929541eC2318f3dCF7e`), enabled only with required runtime configuration/capability checks. RPC configuration references remain server-side. No public-chain execution was verified during this work.
- Central registry lists capability/health/availability, supported assets/schemes, RPC references and explorer. No BTC, Solana, extra networks or automatic fallback are advertised as working. Execution mode persists on transactions/intents.

## Verification

Current-session results are recorded below. Earlier report results are not claimed as current verification.

- Production build (TypeScript and Vite): passed.
- Initial delivery regression run: four passed, one failed because the reservation test invoked a fixture-only fault through storefront dispatch. Corrected it to explicitly authorize and dispatch the isolated fixture; broader rerun results follow below.

## Reproduce

1. Configure PostgreSQL using the existing environment conventions. Run `npm run db:setup` and `npx prisma generate` (or apply the additive migrations to an existing managed database and apply invariants). Back up existing data before operational schema changes.
2. Run `CRYPBRIDGE_MODE=simulation npm run dev`; open `/blue-team/ai-agent`.
3. Browse products, select Digital Planner (or a course/API pass), review and approve. Click Open purchased resource. Download the native sample; for an API pass run its authenticated sample endpoint.
4. Reload the resource page, then visit Purchases and open the same item. Wallet and payment history remain backed by PostgreSQL.
5. Open internal testing controls and run `fulfillment-retry`, `concurrent-funds`, `full-refund` or `controlled-transfers` with a reproduction seed. Open the resulting tracking evidence and select a payment. Expand transaction/ledger evidence to compare graph edges with recorded transfers.
6. Test an unapproved purchase resource URL: expect payment-required. Use another session/workspace: expect not-found. Retrying delivery must not create a second settlement.

## Remaining limitations

Local EVM is unavailable. Public RPC, facilitator behavior, receipt/indexing/reorganization handling and public fund-flow expansion require configured-chain integration verification; internal regression success does not establish these capabilities. The internal library's pending-submission and uncertain-settlement cases share the facilitator-timeout fault; controlled transfers use the isolated baseline wrong-recipient incident and its recorded relay transfers. There is no universal cross-chain tracing, exchange attribution or recovery. Historical modeled gas/block fields remain for compatibility and are labeled as such. Resources are small product-specific samples, not third-party commercial fulfillment. Production merchant refund authority and user identity require deployment-specific integration.

### Final current-session results

- `npx vitest run tests/lab-delivery-wallet.test.ts tests/lab-catalog.test.ts tests/lab.test.ts tests/lab-prototype.test.ts`: **105 passed**, four files. Includes all catalog deliveries/downloads, unpaid/other-session rejection, retry without charging, one entitlement/settlement, concurrent fund reservations, refund serialization/revocation, internal explorer exclusion and existing Guardian/token/network/indexing regressions.
- `npx playwright test tests/e2e/catalog-attacks.spec.ts --grep 'Digital Planner|Python Fundamentals'`: **2 passed**. Both perform actual chat purchases, open distinct content, reload the resource page and access it from purchase history. The history now has a direct Open purchased resource action alongside Inspect.
- `npm run build`: passed after the final UI changes.
- A real process-restart test and configured public-testnet tests were not run in this session. Backend tests use a disposable PostgreSQL schema; browser checks use the existing local application. Refresh persistence was verified in the browser; process restart remains an explicit verification limitation.
- Final isolated rerun after the ownership/not-found adjustment: `npx vitest run tests/lab-delivery-wallet.test.ts`: **5 passed**.

## Non-stop scam response (Red Team)

Added Red Team → Non-stop scam. Run scam response creates an isolated vulnerable-baseline wrong-recipient incident. It compiles evidence from the actual incident and records submission to an internal simulated custodian. Ten seconds after the initial scam execution, a real internal-ledger transfer moves the scam wallet balance to the controlled custodian; the existing evidence-review policy approves the simulated hold. Outgoing controlled movements from held custodial wallets are rejected. The report includes the scam location/recipient, transfer references, evidence and exchange response. No real institution is contacted.

The due time is persisted in an event. A server timer processes it while running; status polling resumes due work after refresh/restart. Environment locking and completion events deduplicate deposits; exchange intake is idempotent under the same lock. A stopped server cannot execute at the wall-clock deadline; processing resumes on the next status read. The scenario is a single bounded run, with another run available after completion. It does not drain the shopper's wallet repeatedly.

Evidence is automatically compiled, **not AI generated**: no model/provider is configured in this stack. This is stated in the interface and export. No claims of real blockchain settlement, external reporting or exchange freezes are made.

Scam-response verification: production build passed; `tests/lab-scam-response.test.ts` passed (actual ten-second delay, unauthorized workspace rejection, concurrent deposit/intake deduplication, hold enforcement); `tests/e2e/scam-response.spec.ts` passed (Red Team tab, countdown, approved hold, reload persistence and submitted evidence). Evidence can also be downloaded as JSON.

## Blue Team purchase reporting

Purchases now offers Report purchase on each row. The form accepts a description and mock evidence, with a sample-evidence helper. Submission persists a purchase-linked incident marked USER_REPORTED_MOCK / REVIEW_REQUIRED. Reopening the report after refresh shows the submitted evidence. Track reported purchase opens Tracking filtered to that purchase and displays its mock report beside actual confirmed internal transfers. Unpaid/blocked purchases have no invented transfer edges. Reports do not change settlement, entitlement or wallet balances, and do not automatically approve a custodial hold.

GET/POST `/api/lab/purchases/:id/report` require the Blue Team session, owning user and owning sandbox. Text is bounded/validated and rendered escaped. Repeated/concurrent submissions reuse the same purchase report under the environment lock. This flow currently supports internal-ledger purchases; live exchange reporting is not integrated.

Blue Team reporting verification: production build passed; `tests/lab-purchase-reports.test.ts` passed (sandbox isolation, concurrent deduplication, no invented unpaid transfers, actual paid transfer and unchanged payment, no exchange case); `tests/e2e/purchase-report.spec.ts` passed (sample evidence, submission, refresh persistence and purchase-filtered tracking). An initial browser fixture request ran before session initialization; waiting for the initial state response corrected that test setup race.

## Wallet crash and manual test funds

Root cause: `/api/lab/balance` returned Prisma Decimal instances in activity entries. Recursive response redaction traversed those instances into object properties instead of preserving integer strings. Wallet rendering called `BigInt(entry.delta)` and crashed. Balance activity now explicitly serializes each delta with `toFixed(0)` before redaction, preserving all atomic digits. The activity viewer also renders an unavailable state for malformed amounts instead of throwing.

Wallet → Edit test funds accepts a total test USDC balance with up to six decimals. POST `/api/lab/wallet/funds` authenticates the Blue Team session and owning workspace, serializes against purchases through the environment lock, records only the delta as a MANUAL_TEST_FUNDS ledger entry and emits an audit event. Adjustments persist, are idempotent by request key and cannot reduce balance below pending reservations. Funds are internal test ledger values; no on-chain balance is edited. Existing payments and entitlements are preserved.

Wallet verification: production build passed; `tests/lab-wallet-funds.test.ts` passed (2 tests: exact activity serialization, authentication, idempotency, negative input rejection, pending reservation protection, workspace isolation); `tests/e2e/wallet-funds.spec.ts` passed (wallet renders without page errors, editing fractional USDC, activity, persistence after refresh). The initial reservation fixture incorrectly used a NORMAL environment; rerunning with its required REGRESSION environment passed.

### Add USDC

Wallet now has an Add USDC section alongside Edit test funds. Entering an amount increases the existing test balance instead of replacing it. `/api/lab/wallet/funds/add` uses the authenticated Blue Team workspace, integer atomic units, positive amount validation, an idempotency key and the environment lock. Concurrent additions accumulate correctly; replaying the same request does not add twice. Each addition creates an ADD_TEST_USDC ledger entry and audit event. These are internal test funds only.

Add USDC verification: build passed; two backend wallet tests passed, including concurrent additions, duplicate request replay, zero rejection and authentication; browser wallet test passed, including adding 25 USDC to 125.123456 USDC and verifying 150.123456 USDC after refresh.

## Product images and Wallet visibility

Added generated blue/white product-category artwork to catalog cards, purchase review, purchase history and delivered-resource pages. Category artwork is illustrative rather than a promise of exact commercial packaging. Images are local optimized WebP assets with descriptive alternative text, lazy loading, fixed dimensions and a fallback icon. Mobile cards retain readable text and usable selection controls.

Add USDC is now an expanded form at the top of Wallet, above balances and activity, including when balance data is unavailable. Previously it was a collapsed details section below recent activity. The wallet browser regression passed with the Add USDC button visible without expanding a section.

Product-image verification: production build passed; desktop/mobile image-loading and layout check passed; all six local WebP assets returned image/webp successfully. Artwork and the mobile catalog screenshot were visually inspected. Final wallet visibility/add-funds browser regression also passed. Generated artwork totals approximately 144 KB across six category images.

## Frontend fixes from supplied screenshots

Reviewed all four `frontend/Screenshot 2026-11-01 ...` images. They showed native unstyled report textareas, inline labels/buttons, an unstyled tracking selector, excessive graph whitespace, and an unstyled Add USDC input. Added scoped shared consumer form styling, two-column report fields that stack on mobile, clearly grouped actions, wrapped purchase references, an amber mock-evidence notice, and consistently styled wallet controls. Tracking now uses a labeled full-width selector and a compact fixed-height diagram within a light blue canvas. Arrow endpoints follow transfer direction, and transfer edges have larger interactive hit areas. No payment or report state transitions changed.

Verification: production build passed; purchase-report and wallet browser checks passed (2 tests), including report submission, scoped tracking, add/edit funds and refresh persistence. Mobile report layout had no horizontal overflow. Visually inspected `artifacts/report-form-fixed-desktop.png`, `report-form-fixed-mobile.png`, `tracking-fixed-desktop.png` and `wallet-form-fixed.png` against the supplied problem screenshots.

## Blue Team: 15-second tracking setup

Tracking now includes Set up funds & start tracking. Enter a positive test-USDC amount (six decimals supported) and start an isolated baseline incident; this does not spend or alter the shopping wallet. The selected amount is actually transferred through the internal ledger into the tracked test wallet. Live logs expose recorded startup, evidence submission, monitoring observations at 5/10 seconds, custodial deposit and simulated exchange-review events. At the persisted 15-second deadline the existing locked execution logic transfers the tracked funds to the controlled custodial wallet, indexes that movement, and applies the simulated evidence-based hold. The graph updates from the returned actual records. No real institution is contacted.

Authenticated Blue Team endpoints: POST `/api/lab/tracking/start` and GET `/api/lab/tracking/:id/status`. Scope checks prevent access to another workspace. A completion marker and locked exchange intake prevent duplicate deposits/reports. A server timer processes the deadline and status reads resume due work after restart; downtime can delay execution. The existing Red Team scenario retains its original ten-second timing.

Tracking refresh initially exposed a restoration bug: the storage key was read before session status loaded. Active runs now persist in the tracking URL and restore storage after session initialization. Purchase-specific tracking does not automatically load an unrelated saved scenario.

15-second tracking verification: production build passed; existing backend scam-response isolation/deduplication/hold regression passed; `tests/e2e/tracking15.spec.ts` passed after the restoration fix. The browser verified the initial custodial balance was zero with over 13 seconds remaining, live checkpoint logs, refresh during tracking, a final custodial balance of exactly 7.25 test USDC, exactly one custodial-deposit event, and an unchanged shopping balance. Screenshot: `artifacts/tracking15-completed.png`.
