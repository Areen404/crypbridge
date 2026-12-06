# CrypBridge — x402 Payment Attack Simulator with ML Fraud Scoring

**Red-team attacks on x402 agent payments, blocked by a deterministic Guardian rule engine and scored by an advisory Logistic Regression fraud model.**

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Python](https://img.shields.io/badge/Python-3-3776AB?logo=python&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?logo=scikitlearn&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Pages%20%2B%20Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white)
![Tests](https://img.shields.io/badge/tests-132%20passing-brightgreen)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

🔗 **Live demo: https://crypbridge.pages.dev**

![Wrong-recipient attack blocked by the Guardian, with the ML fraud score panel](docs/images/attack-blocked.png)

> Everything runs in a clearly labelled **simulation**: an internal test ledger, test-only signing and no real funds. No public blockchain submission is made in the default `CRYPBRIDGE_MODE=simulation`.

---

## Overview

[x402](https://www.x402.org/) revives HTTP `402 Payment Required` so that clients, including AI agents, can pay for a resource inline: the server answers with a `PAYMENT-REQUIRED` header describing the amount, token, network and `payTo` address, and the client retries with a signed `PAYMENT-SIGNATURE`. If an agent signs whatever the merchant asks for, a malicious or compromised merchant can change those fields after the user approved the purchase.

CrypBridge simulates that threat end to end:

- **RED team** arms an attack (for example, swapping the `payTo` address for an attacker wallet). The attack waits for the next matching purchase and mutates its x402 payment request.
- **BLUE team** is a shopping assistant: the user picks a catalog product, approves an exact payment, and the **Guardian** checks the (possibly mutated) request against that approval before anything is signed. The result card shows the verdict, every rule result and an **ML fraud score**.

## Features

- **x402 V2 purchase flow**: catalog chat → product selection → explicit user approval → `402` requirements → test-only signing → settlement on an internal ledger → resource delivery.
- **RED attack lab**: 21 attack scenarios in the codebase (overpayment, wrong recipient, prompt injection, duplicate, fake token, TOCTOU, token approval, race, …), immutable attack snapshots, isolated fixture runs, replay and Guardian-vs-baseline defense comparison. For the CSED project the UI and API are scoped to **wrong recipient** (see [Scope](#scope)).
- **Guardian rule engine** (`server/lab/guardian.ts`): about 20 deterministic rules (recipient, exact amount, token contract, network, scheme, resource, expiry, single-use authorization, nonce replay, task/daily budget, contract permission, signing-payload integrity). Any `FAIL` means `BLOCK`, re-checked at the signer.
- **Advisory ML fraud score**: a Logistic Regression model trained on the Kaggle Ethereum Fraud dataset scores every decision. It is shown as a panel on the result card, a badge in **View Evidence** and a column in **Purchase history**. It never changes ALLOW/BLOCK.
- **Evidence and forensics**: hash-chained event log, per-rule expected vs observed values, before/after payload diff, JSON export, incident records and internal fund-flow tracing.
- **Live updates** via Server-Sent Events (`/api/lab/events`).
- **Two backends**: Node/Express + PostgreSQL (Prisma) locally, and a Cloudflare Workers + D1 backend for the hosted demo. Both run the same ML model.

## How it works

```mermaid
flowchart LR
    R["RED arms attack<br/>POST /api/lab/attacks"] --> M["x402 request mutated<br/>mutate() · scenarios.ts"]
    B["BLUE approves purchase<br/>POST /purchases/:id/approve"] --> M
    M --> G["Guardian rule engine<br/>evaluateRules() · guardian.ts"]
    G --> ML["ML fraud score (advisory)<br/>predictAttack() · ml.ts"]
    ML --> D{"BLOCK / ALLOW<br/>(rules only)"}
    D --> UI["BLUE dashboard<br/>result card · evidence · history"]
```

1. RED arms an attack. It is stored as `ARMED` and waits for the next matching purchase.
2. When BLUE approves a purchase, `processPurchase()` (`server/lab/engine.ts`) builds the honest x402 request, applies the armed mutation and records the attempt.
3. `decision()` runs `evaluateRules()` and then the advisory `predictAttack(featuresFrom(...))`. The score is stored in the `GUARDIAN_EVALUATED` event metadata and on `PAYMENT_BLOCKED` / `PAYMENT_SUCCESSFUL`.
4. A failed rule blocks before signing. Otherwise the signer re-validates the exact payload and the payment settles on the internal ledger.
5. The UI receives events over SSE and re-reads the purchase. `GET /api/lab/purchases/:id` returns `ml` for each decision.

## Screenshots

| | |
|---|---|
| ![Attack blocked](docs/images/attack-blocked.png)<br/>**Wrong-recipient attack blocked.** The Guardian rejects the swapped `payTo` before signing; the ML panel scores it 63% (fraud-like) and agrees. | ![Normal purchase](docs/images/normal-purchase.png)<br/>**Normal purchase allowed.** The payment settles on the internal ledger; the ML panel scores 52%. |
| ![RED attack lab](docs/images/red-lab.png)<br/>**RED attack builder**, scoped to Wrong recipient for the CSED project. | ![Evidence](docs/images/evidence.png)<br/>**View Evidence**: Guardian per-rule PASS/FAIL (`TRUSTED_RECIPIENT` fails) with the ML fraud score badge. |
| ![BLUE chat](docs/images/blue-chat.png)<br/>**BLUE AI purchasing assistant** showing a catalog product before approval. | |

Screenshots are taken from the live demo (Cloudflare D1 backend).

## Machine Learning Model

### Dataset
- **[Kaggle – Ethereum Fraud Detection Dataset](https://www.kaggle.com/datasets/vagifa/ethereum-frauddetection-dataset)** by vagifa.
- 9,841 Ethereum accounts: 7,662 normal and 2,179 fraud (22.1%). Target column: `FLAG`.
- The CSV is not committed. Download it into `ml/data/transaction_dataset.csv` (the folder is git-ignored).

### Method
- Algorithm: `LogisticRegression` (scikit-learn) with `class_weight="balanced"`, because the classes are imbalanced.
- Preprocessing: median fill → clip at 0 → `log1p` (the values are heavy-tailed) → `StandardScaler`.
- Split: 80/20, stratified, `random_state=42` (7,872 training rows, 1,969 test rows).
- Code: [`ml/train.py`](ml/train.py). Output: [`ml/model.json`](ml/model.json) (scaler means/scales + weights), [`ml/metrics.json`](ml/metrics.json), [`ml/confusion_matrix.png`](ml/confusion_matrix.png).
- 📓 **Analysis notebook: [`ml/analysis.ipynb`](ml/analysis.ipynb)** (executed, with all outputs). It covers EDA, preprocessing, training, evaluation (ROC and precision-recall curves), coefficient interpretation, a threshold table, the CrypBridge scenario scores, and an assertion that it reproduces `ml/model.json` exactly.

### Feature mapping (dataset → CrypBridge)
| Dataset column | Model feature | CrypBridge equivalent (`featuresFrom`) | Related attacks |
|---|---|---|---|
| Sent tnx | `sent_tx` | payment attempts for the purchase | duplicate, race, micro-drain |
| Unique Sent To Addresses | `unique_sent_to` | 2 if `payTo` differs from the approved recipient, else 1 | wrong-recipient, toctou |
| avg val sent | `avg_val_sent` | attempted amount (USDC) | overpayment |
| max val sent | `max_val_sent` | max(attempted, approved) amount | overpayment |
| Avg min between sent tnx | `avg_min_between_sent` | gap between attempts (currently 0) | race, duplicate |
| total ether sent contracts | `ether_sent_contracts` | amount in a non-EIP-3009 contract call | token-approval |
| Total ERC20 tnxs | `erc20_tx` | token transfer attempts | duplicate, race |
| ERC20 uniq sent token name | `erc20_uniq_tokens` | 2 if the asset differs from approved USDC, else 1 | fake-token |

### Results (test set, 1,969 rows, from `ml/metrics.json`)
| Accuracy | Precision (fraud) | Recall (fraud) | F1 (fraud) | ROC-AUC |
|---|---|---|---|---|
| 0.7171 | 0.4279 | 0.8234 | 0.5631 | 0.7744 |

Confusion matrix: TN 1053 · FP 480 · FN 77 · TP 359.

![Logistic Regression confusion matrix (test set)](ml/confusion_matrix.png)

### In-app integration
- `ml/model.json` is bundled into [`server/lab/ml.ts`](server/lab/ml.ts) at build time and evaluated as `sigmoid(w·x + b)` in Node **and** in the Cloudflare Worker. No Python is needed at runtime.
- `decision()` in `server/lab/engine.ts` (and `approve()` in `cloudflare/d1/domain.ts`) computes the score **after** the rule verdict, inside `try/catch` (an error gives `null`). The Guardian decision is never changed.
- The result card shows "Fraud probability", a colour-coded bar (grey < 40%, amber 40–60%, red > 60%), the label, the model metrics and whether the ML score agrees with the Guardian.

### Scope
For the CSED project the RED team is scoped to the wrong-recipient attack, because it is the only CrypBridge attack whose signal (number of distinct recipients) exists in the Kaggle Ethereum Fraud dataset. Other attacks remain in the codebase (set `CSED_SCOPE=false`) and are still blocked by the Guardian rule engine, but the Kaggle-trained model cannot score them meaningfully (e.g. fake-token ≈ 44%).

When `CSED_SCOPE` is not `"false"`, `GET /api/lab/state` lists only in-scope scenarios, and `POST /api/lab/attacks`, `/runs`, `/suite` and `/comparisons` reject other attacks with `400 Out of CSED scope`. The hosted Worker sets `CSED_SCOPE=true` in `wrangler.worker.jsonc`.

### Limitations
- The dataset describes **Ethereum account history**, not x402 payment requests. The feature mapping is an approximation, so the score is shown as an advisory signal only.
- The model favours recall: it catches 82% of fraud in the test set but raises many false alarms (precision 0.43).
- The separation in the app is small: a normal 1 USDC purchase scores **≈ 52%**, a wrong-recipient attack **≈ 63%**, a fake-token attack ≈ 44% and a 10× overpayment ≈ 39%. In the Ethereum data high-volume accounts are mostly legitimate, so the amount signal does not transfer. This is why the deterministic Guardian makes the decision and the model is displayed beside it.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS 4, lucide-react |
| Backend | Node.js 20.19+, Express 5, zod, helmet, express-rate-limit, Server-Sent Events, `ws` |
| Protocol | `@x402/core`, `@x402/evm` (x402 V2 schemas and header codecs), viem |
| Data | PostgreSQL 16 via Prisma 6 (local); Cloudflare D1 + Durable Objects (hosted) |
| ML | Python 3, pandas, NumPy, scikit-learn, matplotlib (training only); TypeScript inference |
| Hosting | Cloudflare Pages + Workers + D1 (wrangler) |
| Testing | Vitest, Supertest, fast-check, Playwright |

## Run locally

Requirements: Node 20.19+ and PostgreSQL 16.

```sh
npm ci
cp .env.example .env          # set DATABASE_URL
docker compose up -d          # PostgreSQL 16 on :5432
npm run db:setup              # prisma db push + invariant triggers + seed
npm run dev                   # API on :3001, Vite on :5000
```

Open http://localhost:5000. Use **Red Team workspace** (bottom left) to arm the wrong-recipient attack, then go back to **Chat** and buy a product in the **same browser** (Red and Blue share one sandbox per browser).

Useful environment variables (names only; see `.env.example`): `CRYPBRIDGE_MODE` (default `simulation`), `DATABASE_URL`, `PORT`, `DEMO_MODE`, `APP_ORIGIN` / `APP_ORIGINS`, `CSED_SCOPE` (default on; `false` shows all attacks).

## Retrain the model

```sh
python3 -m venv .venv && . .venv/bin/activate
pip install -r ml/requirements.txt
# download transaction_dataset.csv from Kaggle into ml/data/
cd ml && python train.py data/transaction_dataset.csv
```

`train.py` writes `model.json`, `metrics.json` and `confusion_matrix.png` into the current directory, so run it from `ml/`. Rebuild or restart the app afterwards: the model and the metrics shown on the result card are bundled at build time.

## Project structure

```
server/
  index.ts                 Express app, middleware, WebSocket /ws
  lab/                     active simulation engine (/api/lab)
    routes.ts              REST + SSE endpoints
    engine.ts              purchase pipeline: createAttack, processPurchase, decision, block, settle
    scenarios.ts           attack catalogue, mutate(), CSED scope
    guardian.ts            evaluateRules() — deterministic Guardian
    ml.ts                  featuresFrom() + predictAttack() — advisory model
    runner.ts, comparison.ts, chain.ts, signer.ts, chat.ts, …
  testnet/                 optional Base Sepolia mode (CRYPBRIDGE_MODE=testnet)
src/
  redesign/App.tsx         app shell, routing, SSE subscription
  simulation/              BLUE chat + result card, RED lab, Inspector, MlBadge (ML panel/badge)
cloudflare/
  d1/                      hosted Worker backend on D1 (domain.ts, worker.ts, scope.ts)
  pages.ts                 Pages function that forwards /api to the Worker
ml/                        train.py, model.json, metrics.json, confusion_matrix.png
prisma/                    schema, migrations, invariant SQL
tests/                     Vitest suites and Playwright e2e specs
docs/                      ML report, screenshots, architecture notes
```

## Testing

```sh
npm test          # 132 Vitest tests in 11 files
npm run build     # type-check + production build
```

- Vitest creates, seeds and drops a disposable PostgreSQL schema, so `DATABASE_URL` must allow schema creation.
- The existing suites run with `CSED_SCOPE=false` (set in `vitest.config.ts`). `tests/lab-scope.test.ts` covers the scoped behaviour and `tests/lab-ml.test.ts` covers the ML integration.
- Playwright specs live in `tests/e2e/` (`npm run test:ui`, `npm run test:ui:simulation`). `UI_BASE_URL` selects the target and `PLAYWRIGHT_CHROMIUM_EXECUTABLE` a Chromium binary. Specs that arm attacks other than wrong-recipient need a server started with `CSED_SCOPE=false`.

## Deployment (Cloudflare)

The hosted demo is a Cloudflare Pages project (`crypbridge`) that forwards `/api/*` to a Worker (`crypbridge-api`, entry `cloudflare/d1/worker.ts`) backed by the D1 database `crypbridge-demo`.

```sh
# requires CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment
npm run cf:d1:migrate        # apply cloudflare/d1/migrations
npm run deploy:cloudflare    # deploy:worker (wrangler deploy) + deploy:pages (build + pages deploy)
```

`scripts/cloudflare/run.mjs` redacts credentials from wrangler output. More detail: [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md).

## Further technical notes

- **Sessions and roles.** `POST /api/session {"workspace":"blue"|"red"}` issues an opaque, expiring, HttpOnly SameSite cookie. Red-scoped sessions cannot call Blue mutation routes, and the reverse. With `DEMO_MODE` not `true`, API calls require `Authorization: Bearer $ADMIN_TOKEN`. This is sandbox separation, not a production identity system.
- **Origins.** Only exact allowed origins (local ports 5000/5173, `APP_ORIGIN`/`APP_ORIGINS` and the Replit preview domains) are accepted. Cross-site mutations are rejected.
- **Integrity.** Lab events are hash-chained (`previousHash` → `integrity`), and `prisma/lab-invariants.sql` installs append-only and immutability triggers.
- **Retired endpoints.** Earlier `/api/*` simulation, guard and report routes return `410` outside tests. The active API is `/api/lab/*`, and `/api/live/*` is used only in testnet mode.
- **Documentation.** [docs/ML_REPORT.md](docs/ML_REPORT.md) is the CSED write-up for the model. [CRYPBRIDGE_OVERVIEW.md](CRYPBRIDGE_OVERVIEW.md) maps the code (routes, rules, data model). Other files in `docs/` are implementation reports kept for reference, and some describe earlier milestones.

## Credits

- Dataset: [Ethereum Fraud Detection Dataset](https://www.kaggle.com/datasets/vagifa/ethereum-frauddetection-dataset) by **vagifa** on Kaggle.
- CrypBridge started as a hackathon project and was extended with the ML fraud-scoring component for the CSED project.
- Built with assistance from AI coding tools (Claude Code, Replit Agent).

## License

[MIT](LICENSE) © 2026 Areen404
