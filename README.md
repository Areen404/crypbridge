# x402 Red/Blue

A runnable, PostgreSQL-backed wallet policy laboratory with a React security dashboard. All payments in this release are **mock authorizations**. Nothing is signed with a blockchain key or settled on-chain.

## Run locally

Node 22+ and PostgreSQL 16 required.

```sh
cp .env.example .env
# Set DATABASE_URL to your PostgreSQL database.
docker compose up -d
npm ci
npm run db:setup
npm run dev
```

Dashboard: http://localhost:5173 · API: http://localhost:3001

`db:setup` creates the schema and reproducible demo fixtures only when no wallets exist. For a fresh installation using tracked SQL migrations, run `npx prisma migrate deploy && npx tsx server/seed.ts`. Do not run migrations against a database initialized with db push without baselining it.

```sh
npm test
npm run build
```

The tests require a seeded database. Use a disposable database for tests: tests persist payment and assessment records. `npm start` runs the API; deploy `dist/` behind a reverse proxy routing `/api` and `/ws` to the API server.

## Working workflows

- Overview reads recorded payment decisions and assessment scores. The chart groups records by their actual hour.
- Wallet Security creates mock public-address configurations and toggles authorization.
- Security Policies persists immutable versions with an audit entry. Amounts are integer token base units.
- Settings offers legitimate, overpayment, wrong-party, and replay demos.
- Red Team Lab / Attack Simulator runs ten categories plus benign controls against native or deliberately vulnerable guards.
- Guard Testing registers operator-approved HTTPS adapters and sends actual HTTP requests.
- Security Reports compares guards and exports real result data to JSON or PDF. The report view is printable HTML.
- Payment Monitor searches and filters up to the latest 500 records and exposes structured details.

## Security boundary

See [architecture](docs/ARCHITECTURE.md) and [adapter contract](docs/ADAPTER.md).

The initial implementation intentionally rejects all non-mock envelopes. Successful mock policy checks consume a nonce and reserve spending in the same PostgreSQL transaction, protected by a transaction advisory lock. `require_approval` never invokes signing. Hard block rules always win. Unknown fields never supply trusted service prices or asset metadata.

## Environment

- `DATABASE_URL`: PostgreSQL connection secret.
- `DEMO_MODE=true`: anonymous local demonstration. Do not expose this configuration publicly.
- `DEMO_MODE=false`: API requires `Authorization: Bearer ADMIN_TOKEN` on every request. The dashboard has no production login UI yet.
- `ADMIN_TOKEN`: server-side operator token; no default.
- `APP_ORIGIN`: allowed browser mutation origin.
- `PORT`: API port, default 3001.
- `GUARD_ALLOWED_ORIGINS`: comma-separated exact HTTPS origins approved by the operator.
- `GUARD_API_TOKEN`: optional server-only outbound credential; never stored in the database.

## Protocol and testnet integration status

Reviewed the [official V2 specification](https://github.com/x402-foundation/x402/blob/main/specs/x402-specification-v2.md) and installed official `@x402/core` / `@x402/evm`. `/api/payments/inspect` decodes `PAYMENT-REQUIRED` through the official SDK. The testing envelope wraps V2 requirements but is not an official signed payment payload. The mock signature marker is a simulation control, **not cryptographic signature verification**.

**Not production complete:** live EIP-712 verification, official SDK payment creation, facilitator verification/settlement, external signer integration, on-chain balances, user registration/password sessions, multi-tenant RBAC, per-service/token budgets, approval completion, comprehensive attack variants, Playwright browser coverage, and custom JSON adapters remain unimplemented. Current tests cover representative cases, not every protocol attack variant. The UI uses Tailwind, Lucide, and Recharts with custom components rather than shadcn/ui.

Before enabling testnet payments, implement an isolated signer using the official EVM exact client; enforce the guard before SDK payment creation; bind the returned authorization to trusted requirements; verify EIP-3009 signatures and chain state with the official exact facilitator; then settle explicitly through a configured Base Sepolia RPC/facilitator. Persist verified, authorized, submitted, and settled states separately, and require a receipt before displaying settlement. No live signing path is currently enabled, so missing integrations fail closed.
