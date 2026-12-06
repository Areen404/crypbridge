import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { db } from "../server/config";
import { Scope, seedCatalog } from "../server/lab/core";
import { runScenario } from "../server/lab/runner";
import { inspectPurchase } from "../server/lab/engine";
import { featuresFrom, predictAttack } from "../server/lab/ml";
process.env.CRYPBRIDGE_MODE = "simulation";
const scope: Scope = { userId: "lab-ml-test-user", sandboxId: "lab-ml-isolation" };
const DECISION_EVENTS = ["GUARDIAN_EVALUATED", "SIGNER_REVALIDATED_PAYLOAD"];

async function purchaseFor(category: any, seed: string) {
  const r = await runScenario(scope, category, seed);
  const p = await db.labPurchase.findFirstOrThrow({ where: { environmentId: r.environmentId }, orderBy: { ordinal: "asc" } });
  const events = await db.labEvent.findMany({ where: { environmentId: r.environmentId }, orderBy: { sequence: "asc" } });
  return { p, events, inspected: await inspectPurchase(scope, p.id) };
}

beforeAll(async () => {
  await seedCatalog();
}, 30000);
afterAll(() => db.$disconnect());

describe("advisory ML prediction", () => {
  it("loads the committed model and returns a bounded probability", () => {
    const ml = predictAttack(featuresFrom({ authorization: { amount: "1000000" }, input: { requirements: { accepts: [{ amount: "1000000" }] } } }, 1));
    expect(ml).not.toBeNull();
    expect(ml!.probability).toBeGreaterThanOrEqual(0);
    expect(ml!.probability).toBeLessThanOrEqual(1);
    expect(ml!.model).toBe("logreg-eth-fraud-v1");
  });

  it("records ml on decision and PAYMENT_SUCCESSFUL events and exposes it per decision", async () => {
    const { events, inspected } = await purchaseFor("normal", "ml:normal");
    const decisions = events.filter((e) => DECISION_EVENTS.includes(e.type));
    expect(decisions.length).toBeGreaterThan(0);
    for (const e of decisions) expect(typeof (e.metadata as any).ml.probability).toBe("number");
    const success = events.find((e) => e.type === "PAYMENT_SUCCESSFUL");
    expect(typeof (success!.metadata as any).ml.probability).toBe("number");
    expect(inspected.decisions.length).toBeGreaterThan(0);
    for (const d of inspected.decisions) expect(typeof (d as any).ml.probability).toBe("number");
  }, 60000);

  it("records ml on PAYMENT_BLOCKED and never changes the Guardian verdict", async () => {
    const { events, inspected } = await purchaseFor("wrong-recipient", "ml:wrong-recipient");
    const blocked = events.find((e) => e.type === "PAYMENT_BLOCKED");
    expect(typeof (blocked!.metadata as any).ml.probability).toBe("number");
    const guardian = inspected.decisions.find((d: any) => d.stage === "GUARDIAN") as any;
    expect(guardian.decision).toBe("BLOCK");
    expect(guardian.rules.find((r: any) => r.ruleId === "AUTHORIZED_RECIPIENT").status).toBe("FAIL");
    // The recorded verdict must equal what the rule engine alone decides from its recorded rule outcomes.
    for (const d of inspected.decisions as any[])
      expect(d.decision).toBe(d.rules.some((r: any) => r.status === "FAIL") ? "BLOCK" : "ALLOW");
  }, 60000);
});
