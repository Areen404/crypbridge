import React from "react";
// Evaluation metrics produced by ml/train.py; bundled at build time so the card never hardcodes them.
import metrics from "../../ml/metrics.json";

export type MlPrediction = {
  label: "fraud-like" | "normal";
  probability: number;
  confidence: number;
  model: string;
  features: Record<string, number>;
} | null | undefined;

export const ML_TOOLTIP =
  "Advisory model trained on Kaggle Ethereum fraud data — Guardian rules make the final decision";

/** Neutral below 40%, amber from 40% to 60%, red above 60%. */
export function mlTone(probability: number) {
  const pct = probability * 100;
  return pct > 60 ? "status-danger" : pct >= 40 ? "status-review" : "status-neutral";
}

export function MlBadge({ ml, compact = false }: { ml: MlPrediction; compact?: boolean }) {
  if (!ml || typeof ml.probability !== "number")
    return <span className="cb-status status-neutral sim-ml-badge" title={ML_TOOLTIP}>ML: n/a</span>;
  const pct = Math.round(ml.probability * 100);
  return (
    <span className={`cb-status ${mlTone(ml.probability)} sim-ml-badge`} title={`${ML_TOOLTIP} (${ml.model})`}
      data-ml-label={ml.label}>
      {compact ? `${pct}%` : `ML fraud score: ${pct}%`}
    </span>
  );
}


const pct = (v: number) => (v * 100).toFixed(1).replace(/\.0$/, "");

/** Main result-card panel: fraud probability, label, provenance and agreement with the Guardian verdict. */
export function MlPredictionPanel({ ml, decision }: { ml: MlPrediction; decision?: string }) {
  const valid = !!ml && typeof ml.probability === "number";
  const probability = valid ? Math.round(ml!.probability * 100) : 0;
  const fraudLike = valid && ml!.label === "fraud-like";
  const agrees = valid && decision ? (decision === "BLOCK") === fraudLike : null;
  const tone = valid ? mlTone(ml!.probability) : "status-neutral";
  return (
    <section className={`sim-ml-panel ${tone}`} aria-label="ML prediction" title={ML_TOOLTIP}>
      <small>ML Prediction (Logistic Regression)</small>
      {valid ? (
        <>
          <div className="sim-ml-headline">
            <strong>Fraud probability: {probability}%</strong>
            <span className={`cb-status ${tone}`}>{fraudLike ? "Fraud-like" : "Normal"}</span>
          </div>
          <div className="sim-ml-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={probability}
            aria-label="Fraud probability">
            <span style={{ width: `${probability}%` }} />
          </div>
        </>
      ) : (
        <p className="sim-ml-unavailable">ML prediction unavailable</p>
      )}
      <p className="sim-ml-meta">
        Trained on Kaggle Ethereum Fraud Dataset · Accuracy {pct(metrics.accuracy)}% · ROC-AUC {metrics.roc_auc.toFixed(2)}
      </p>
      {decision && (
        <p className="sim-ml-agreement">
          Guardian decision: <strong>{decision}</strong>
          {agrees !== null && <> · ML: <span className={agrees ? "status-good" : "status-review"}>{agrees ? "agrees" : "disagrees"}</span></>}
        </p>
      )}
    </section>
  );
}
