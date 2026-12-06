import { readJsonResponse } from "../json-response";
export const EPOCH = 1767225600000;
export const virtualTime = (ms: number) => new Date(EPOCH + ms).toISOString();
export const outcome = (state: string) =>
  ({
    COMPLETED: "Authorized payment completed",
    BLOCKED: "Guardian blocked unauthorized payment",
    FAILED: "Payment Failed",
    PENDING: "Settlement uncertain",
    REVIEW: "Verification Required",
    CANCELED: "Payment Rejected",
    AWAITING_APPROVAL: "Awaiting approval",
    AUTHORIZED: "Processing",
  })[state] || state;
export async function downloadReport(path: string, filename: string) {
  const r = await fetch(path);
  const data = await readJsonResponse(r, path);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function statusTone(status: string) {
  if (["COMPLETED", "PASS", "ALLOW", "BLOCK", "BLOCKED", "SETTLED"].includes(status)) return "status-good";
  if (["FAIL", "TRIGGERED", "EVALUATING", "UNAUTHORIZED"].includes(status)) return "status-danger";
  if (["AWAITING_APPROVAL", "PENDING", "REVIEW", "AUTHORIZED"].includes(status)) return "status-review";
  if (["ARMED", "DRAFT"].includes(status)) return "status-info";
  return "status-neutral";
}
