# CrypBridge: Advisory ML Fraud Scoring for x402 Agent Payments

*CSED project report · Areen404 · 2026*

> The full executed analysis (EDA, plots, threshold table and model export) is in [`ml/analysis.ipynb`](../ml/analysis.ipynb).

## 1. Problem

With the x402 protocol an AI agent pays for web resources inline. The merchant returns a `402 Payment Required` response describing the amount, token, network and recipient (`payTo`), and the agent signs a matching authorization. If the merchant is malicious or compromised, it can change those fields after the user approved the purchase. The most direct example is the **wrong-recipient attack**: the merchant swaps `payTo` for an attacker's wallet.

CrypBridge already stops these attacks with a deterministic **Guardian** rule engine (`server/lab/guardian.ts`), which compares every payment request against the user's immutable approval. The question for this project was:

> Can a model trained on real-world blockchain fraud data provide a useful, explainable *second signal* next to the rules, without weakening them?

## 2. Dataset

- **Source:** [Ethereum Fraud Detection Dataset](https://www.kaggle.com/datasets/vagifa/ethereum-frauddetection-dataset) (Kaggle, vagifa).
- **Size:** 9,841 Ethereum accounts, 7,662 normal and 2,179 flagged as fraud (22.1%). Target column: `FLAG`.
- **Unit of observation:** an account's transaction history (counts, values and timing of sent/received transactions and ERC-20 activity). It is *not* individual payment requests. This mismatch is the main constraint on the project (Section 7).

### Feature selection

Of roughly 50 columns, eight were chosen because CrypBridge can compute an equivalent for every payment attempt (`featuresFrom()` in `server/lab/ml.ts`):

| Dataset column | Model feature | CrypBridge equivalent |
|---|---|---|
| Sent tnx | `sent_tx` | payment attempts for the purchase |
| Unique Sent To Addresses | `unique_sent_to` | 2 if `payTo` differs from the approved recipient, else 1 |
| avg val sent | `avg_val_sent` | attempted amount (USDC) |
| max val sent | `max_val_sent` | max(attempted, approved) amount |
| Avg min between sent tnx | `avg_min_between_sent` | gap between attempts (0 in the current integration) |
| total ether sent contracts | `ether_sent_contracts` | amount in a non-EIP-3009 contract call |
| Total ERC20 tnxs | `erc20_tx` | token transfer attempts |
| ERC20 uniq sent token name | `erc20_uniq_tokens` | 2 if the asset differs from approved USDC, else 1 |

## 3. Preprocessing

1. Missing values filled with the column median; negative values clipped to 0.
2. `log1p` transform, because transaction counts and values are heavily right-skewed.
3. `StandardScaler`, fitted on the training split only.
4. 80/20 stratified train/test split, `random_state=42`: 7,872 training rows and 1,969 test rows.

## 4. Model

- **Algorithm:** Logistic Regression (scikit-learn), `class_weight="balanced"` to compensate for the 22% minority class, `max_iter=1000`, decision threshold 0.5.
- **Why Logistic Regression:** it is interpretable (each coefficient has a sign and a size), it is cheap to evaluate, and it can be exported as plain numbers. The whole model is a scaler (means and scales), eight weights and an intercept in `ml/model.json`, so the application can evaluate it without Python.

Learned coefficients (on standardized log features):

| Feature | Coefficient | Reading |
|---|---|---|
| `sent_tx` | −2.523 | many sent transactions → more likely a normal account |
| `unique_sent_to` | +1.237 | more distinct recipients → more fraud-like |
| `erc20_tx` | +0.985 | token activity → more fraud-like |
| `erc20_uniq_tokens` | −0.558 | more distinct tokens → slightly less fraud-like |
| `avg_val_sent` | −0.394 | larger average value → less fraud-like |
| `max_val_sent` | −0.179 | larger max value → less fraud-like |
| `ether_sent_contracts` | −0.114 | contract spending → slightly less fraud-like |
| `avg_min_between_sent` | +0.081 | longer gaps → slightly more fraud-like |

Intercept: −0.629.

## 5. Results

Test set, 1,969 accounts (`ml/metrics.json`):

| Metric | Value |
|---|---|
| Accuracy | **0.717** |
| Precision (fraud) | 0.428 |
| Recall (fraud) | **0.823** |
| F1 (fraud) | 0.563 |
| ROC-AUC | **0.774** |

Confusion matrix: TN 1053 · FP 480 · FN 77 · TP 359. Specificity is 0.687 (1053 / 1533), and precision for the normal class is 0.932 (1053 / 1130).

![Confusion matrix](../ml/confusion_matrix.png)

The balanced class weight pushes the model towards **recall**: it finds 82% of fraudulent accounts, at the cost of flagging about 31% of normal accounts. ROC-AUC 0.77 shows a moderate ability to rank fraud above normal accounts with only eight simple features.

## 6. Integration in CrypBridge

- `ml/model.json` is imported as a JSON module into `server/lab/ml.ts` and bundled at build time. It runs as `sigmoid(w·x + b)` in Node (local PostgreSQL backend) and in the Cloudflare Worker (hosted D1 backend).
- In `decision()` (`server/lab/engine.ts`) the score is computed **after** `evaluateRules()`, inside `try/catch` (any error gives `null`), and stored in the `GUARDIAN_EVALUATED`, `PAYMENT_BLOCKED` and `PAYMENT_SUCCESSFUL` event metadata. `GET /api/lab/purchases/:id` exposes it for each decision. **ALLOW/BLOCK is decided by the rules alone.** An automated test checks that every recorded verdict equals the rule outcome.
- The BLUE result card shows an "ML Prediction (Logistic Regression)" panel: fraud probability, a colour-coded bar, the label, the model metrics, and whether the score agrees with the Guardian. The **View Evidence** inspector and **Purchase history** table show the same score.
- **Scope:** the RED team is restricted (`CSED_SCOPE`) to the wrong-recipient attack, the only attack whose signal (`unique_sent_to`) exists in the dataset.

Scores observed in the running app (1 USDC product):

| Scenario | Guardian | ML fraud probability | Agreement |
|---|---|---|---|
| Normal purchase | ALLOW | 52% (fraud-like) | disagrees |
| Wrong-recipient attack | BLOCK | **63%** (fraud-like) | agrees |
| Fake-token attack (out of scope) | BLOCK | 44% (normal) | disagrees |
| 10× overpayment (out of scope) | BLOCK | 39% (normal) | disagrees |

## 7. Limitations

- **Domain shift.** The model learned from *account histories*, while CrypBridge scores *single payment requests*. Most features are approximations, and `sent_tx`, `erc20_tx` and the timing feature are nearly constant for a single purchase.
- **Weak separation.** The wrong-recipient attack scores only 11 percentage points above a normal purchase (63% vs 52%). Because the normal purchase also lands above the 0.5 threshold, the label alone does not separate them.
- **Amount signal does not transfer.** In the Ethereum data high-value, high-volume accounts are mostly legitimate, so larger amounts *lower* the score. An overpayment attack therefore looks less fraudulent.
- **Precision.** 0.43 precision on the test set means most alerts would be false alarms if the model were used on its own.

These limitations are why the model is presented strictly as an **advisory** signal beside the deterministic Guardian, and why the RED scope is limited to the attack the data can represent.

## 8. Future work

- Collect labelled **x402 payment attempts** from the simulator (`/api/lab/runs` and `/suite` already produce labelled runs with full payloads) and train on in-domain features: recipient change, amount ratio, asset/network change, retry count and timing.
- Compute per-session features properly: distinct recipients across a task, real inter-attempt gaps and approval history.
- Calibrate probabilities (Platt or isotonic) and tune the threshold for the desired false-alarm rate.
- Compare with tree models (gradient boosting) and report SHAP-style explanations next to the Guardian rules.

## Reproducibility

The notebook [`ml/analysis.ipynb`](../ml/analysis.ipynb) runs the same pipeline step by step and asserts that its export is byte-for-byte identical to the committed `ml/model.json`. To regenerate the model from the command line:

```sh
pip install -r ml/requirements.txt
cd ml && python train.py data/transaction_dataset.csv
```

Running this regenerates `model.json`, `metrics.json` and `confusion_matrix.png`. With `random_state=42` it reproduces the numbers above exactly. The committed `model.json` was verified to have the same content (all weights and scaler values) as a fresh training run.
