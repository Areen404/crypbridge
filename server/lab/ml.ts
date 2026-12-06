// server/lab/ml.ts — advisory ML prediction (never overrides evaluateRules)
// Model: logistic regression trained in ml/train.py on Kaggle "Ethereum Fraud Detection" (vagifa).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

type Model = { model: string; features: string[]; mean: number[]; scale: number[];
  coef: number[]; intercept: number; threshold: number };
export type MlPrediction = { label: "fraud-like" | "normal"; confidence: number;
  probability: number; model: string; features: Record<string, number> } | null;

let model: Model | null = null;
function load(): Model | null {
  if (model) return model;
  // Cloudflare Workers have no bundled ml/model.json on disk: fail open (rules still decide).
  if (process.env.CLOUDFLARE_WORKER === "true") return null;
  try {
    // Resolved relative to this file, so it works for tsx dev/start regardless of the working directory.
    model = JSON.parse(readFileSync(fileURLToPath(new URL("../../ml/model.json", import.meta.url).href), "utf8"));
  } catch { model = null; }
  return model;
}

const USDC_DECIMALS = 1_000_000; // atomic units -> token units

/** Map a Guardian Context to the dataset's feature names. */
export function featuresFrom(c: any, attemptsInTask = 1, distinctRecipients?: number,
  minutesBetweenAttempts = 0): Record<string, number> {
  const r = c?.input?.requirements?.accepts?.[0] ?? {};
  const a = c?.authorization ?? {};
  const amount = Number(r.amount ?? 0) / USDC_DECIMALS;
  const approved = Number(a.amount ?? 0) / USDC_DECIMALS;
  const recipientChanged = r.payTo && a.recipient && r.payTo.toLowerCase() !== a.recipient.toLowerCase();
  const tokenChanged = r.asset && a.asset && r.asset.toLowerCase() !== a.asset.toLowerCase();
  const isContractCall = c?.input?.operation?.kind && c.input.operation.kind !== "eip3009";
  return {
    sent_tx: attemptsInTask,
    unique_sent_to: distinctRecipients ?? (recipientChanged ? 2 : 1),
    avg_val_sent: amount,
    max_val_sent: Math.max(amount, approved),
    avg_min_between_sent: minutesBetweenAttempts,
    ether_sent_contracts: isContractCall ? amount : 0,
    erc20_tx: attemptsInTask,
    erc20_uniq_tokens: tokenChanged ? 2 : 1,
  };
}

/** Returns null if the model file is missing (fails open: rules still decide). */
export function predictAttack(features: Record<string, number>): MlPrediction {
  const m = load();
  if (!m) return null;
  let z = m.intercept;
  m.features.forEach((name, i) => {
    const x = Math.log1p(Math.max(0, features[name] ?? 0));
    z += m.coef[i] * ((x - m.mean[i]) / m.scale[i]);
  });
  const probability = 1 / (1 + Math.exp(-z));
  const fraud = probability >= m.threshold;
  return { label: fraud ? "fraud-like" : "normal", probability: +probability.toFixed(4),
    confidence: +(fraud ? probability : 1 - probability).toFixed(4), model: m.model, features };
}

