import React from "react";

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
