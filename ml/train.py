"""Train CrypBridge's advisory fraud model on the Kaggle Ethereum Fraud Detection dataset.
Dataset: https://www.kaggle.com/datasets/vagifa/ethereum-frauddetection-dataset (FLAG: 1 = fraud)
Method: Logistic Regression (scikit-learn) on log-scaled, standardized features.
Output: model.json (weights read by server/lab/ml.ts) + metrics.json + confusion_matrix.png
"""
import json, sys
import numpy as np, pandas as pd
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, precision_score, recall_score, f1_score,
                             roc_auc_score, confusion_matrix, classification_report)

CSV = sys.argv[1] if len(sys.argv) > 1 else "data/transaction_dataset.csv"

# Features chosen because CrypBridge can compute an equivalent for every payment attempt
FEATURES = {
    "sent_tx":            "Sent tnx",                        # attempts in this task (duplicate/race/micro-drain)
    "unique_sent_to":     "Unique Sent To Addresses",        # distinct payTo values seen (wrong-recipient/toctou)
    "avg_val_sent":       "avg val sent",                    # average amount per attempt
    "max_val_sent":       "max val sent",                    # largest amount (overpayment)
    "avg_min_between_sent": "Avg min between sent tnx",      # time gap between attempts (race ≈ 0)
    "ether_sent_contracts": "total ether sent contracts",    # value sent to contracts (token-approval)
    "erc20_tx":           " Total ERC20 tnxs",               # token transfers
    "erc20_uniq_tokens":  " ERC20 uniq sent token name",     # distinct tokens used (fake-token)
}

df = pd.read_csv(CSV)
X = df[list(FEATURES.values())].copy()
X.columns = list(FEATURES.keys())
X = X.fillna(X.median()).clip(lower=0)
X = np.log1p(X)                       # heavy-tailed values -> log scale
y = df["FLAG"].astype(int)
print("rows:", len(df), "| fraud:", int(y.sum()), f"({y.mean():.1%})")

X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
scaler = StandardScaler().fit(X_tr)
model = LogisticRegression(class_weight="balanced", max_iter=1000).fit(scaler.transform(X_tr), y_tr)

p = model.predict_proba(scaler.transform(X_te))[:, 1]
pred = (p >= 0.5).astype(int)
metrics = {
    "accuracy": accuracy_score(y_te, pred), "precision": precision_score(y_te, pred),
    "recall": recall_score(y_te, pred), "f1": f1_score(y_te, pred), "roc_auc": roc_auc_score(y_te, p),
    "train_rows": len(X_tr), "test_rows": len(X_te),
}
cm = confusion_matrix(y_te, pred)
print(classification_report(y_te, pred, target_names=["normal", "fraud"]))
print({k: round(v, 4) if isinstance(v, float) else v for k, v in metrics.items()})
print("confusion matrix [[TN FP][FN TP]]:", cm.tolist())

coef = dict(zip(FEATURES.keys(), model.coef_[0].round(6).tolist()))
print("coefficients:", coef)

json.dump({
    "model": "logreg-eth-fraud-v1", "algorithm": "LogisticRegression",
    "dataset": "kaggle:vagifa/ethereum-frauddetection-dataset",
    "transform": "log1p then standardize", "threshold": 0.5,
    "features": list(FEATURES.keys()),
    "mean": scaler.mean_.round(6).tolist(), "scale": scaler.scale_.round(6).tolist(),
    "coef": model.coef_[0].round(6).tolist(), "intercept": round(float(model.intercept_[0]), 6),
}, open("model.json", "w"), indent=2)
json.dump({**{k: round(v, 4) if isinstance(v, float) else v for k, v in metrics.items()},
           "confusion_matrix": cm.tolist(), "coefficients": coef}, open("metrics.json", "w"), indent=2)

fig, ax = plt.subplots(figsize=(4, 4))
ax.imshow(cm, cmap="Blues")
for i in range(2):
    for j in range(2):
        ax.text(j, i, cm[i, j], ha="center", va="center", fontsize=14)
ax.set_xticks([0, 1], ["normal", "fraud"]); ax.set_yticks([0, 1], ["normal", "fraud"])
ax.set_xlabel("Predicted"); ax.set_ylabel("Actual"); ax.set_title("Logistic Regression – test set")
fig.tight_layout(); fig.savefig("confusion_matrix.png", dpi=120)

