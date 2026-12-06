import { Tx, initialDefaults } from "./core";
import type { Context } from "./guardian";

export async function paymentContext(
  tx: Tx,
  p: any,
  input: any,
  allowReserved = false,
): Promise<Context> {
  const env = await tx.labEnvironment.findUniqueOrThrow({
      where: { id: p.environmentId },
    }),
    authorization = await tx.labAuthorization.findUnique({
      where: { purchaseId: p.id },
    }),
    task = await tx.labTask.findUniqueOrThrow({ where: { id: p.taskId } });
  const settled = !!(await tx.labSettlement.findFirst({
    where: { purchaseId: p.id, state: "SETTLED" },
  }));
  const spent = await tx.labPurchase.findMany({
    where: {
      environmentId: p.environmentId,
      state: { in: ["COMPLETED", "PENDING"] },
    },
  });
  let taskSpent = 0n,
    dailySpent = 0n;
  for (const s of spent) {
    if (s.state === "PENDING") {
      if (allowReserved && s.id === p.id) continue;
      if (s.taskId === p.taskId) taskSpent += BigInt(s.amount);
      dailySpent += BigInt(s.amount);
      continue;
    }
    const transaction = s.transactionId
      ? await tx.labTransaction.findUnique({ where: { id: s.transactionId } })
      : null;
    if (!transaction || transaction.status !== "SUCCESS") continue;
    if (s.taskId === p.taskId) taskSpent += BigInt(transaction.tokenAmount);
    if (
      Math.floor(transaction.timestamp / 86400000) ===
      Math.floor(env.clock / 86400000)
    )
      dailySpent += BigInt(transaction.tokenAmount);
  }
  return {
    authorization,
    authorizationReserved:
      !allowReserved &&
      !!(await tx.labSigning.findFirst({ where: { purchaseId: p.id } })),
    trusted: p.trusted,
    purchaseState: p.state,
    input,
    clock: env.clock,
    settled,
    nonceUsed: authorization?.status === "CONSUMED",
    taskSpent,
    dailySpent,
    taskBudget: task.budget,
    dailyLimit: task.dailyLimit,
  };
}
