import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../server/index";
import { db } from "../server/config";
import { seedCatalog } from "../server/lab/core";
process.env.CRYPBRIDGE_MODE = "simulation";
const previous = process.env.CSED_SCOPE;

beforeAll(async () => {
  process.env.CSED_SCOPE = "true";
  await seedCatalog();
}, 30000);
afterAll(async () => {
  process.env.CSED_SCOPE = previous;
  await db.$disconnect();
});

describe("CSED scope (CSED_SCOPE=true)", () => {
  it("lists only the ML-scoped attack in the scenario library", async () => {
    const red = request.agent(app);
    await red.post("/api/session").send({ workspace: "red" }).expect(200);
    const state = (await red.get("/api/lab/state").expect(200)).body;
    expect(state.scenarios.map((s: any) => s.category)).toEqual(["wrong-recipient"]);
    expect(state.csedScope).toEqual({ enabled: true, attacks: ["wrong-recipient"] });
  });

  it("rejects out-of-scope attacks, runs, suites and comparisons with 400 but accepts wrong-recipient", async () => {
    const red = request.agent(app);
    await red.post("/api/session").send({ workspace: "red" }).expect(200);
    for (const [path, body] of [
      ["/api/lab/attacks", { category: "fake-token" }],
      ["/api/lab/runs", { category: "overpayment", seed: "csed-scope" }],
      ["/api/lab/suite", { seed: "csed-scope", categories: ["normal", "duplicate"] }],
      ["/api/lab/comparisons", { category: "prompt-injection", seed: "csed-scope" }],
    ] as const) {
      const r = await red.post(path).send(body);
      expect(r.status, path).toBe(400);
      expect(r.body).toMatchObject({ code: "OUT_OF_CSED_SCOPE", error: "Out of CSED scope" });
    }
    const armed = await red.post("/api/lab/attacks").send({ category: "wrong-recipient" }).expect(200);
    expect(armed.body).toMatchObject({ category: "wrong-recipient", status: "ARMED" });
  }, 60000);
});
