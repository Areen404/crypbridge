ALTER TABLE "LabTransaction" ADD COLUMN IF NOT EXISTS "executionMode" TEXT NOT NULL DEFAULT 'internal-ledger';
ALTER TABLE "LiveIntent" ADD COLUMN IF NOT EXISTS "executionMode" TEXT NOT NULL DEFAULT 'public-testnet';
ALTER TABLE "ChainTransaction" ADD COLUMN IF NOT EXISTS "executionMode" TEXT NOT NULL DEFAULT 'public-testnet';
CREATE TABLE "LabEntitlement" (
 "purchaseId" TEXT PRIMARY KEY REFERENCES "LabPurchase"(id), "environmentId" TEXT NOT NULL REFERENCES "LabEnvironment"(id),
 "userId" TEXT NOT NULL, "productId" TEXT NOT NULL, "resourceId" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'PENDING',
 "error" TEXT, "attempts" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "LabRefund" (
 "id" TEXT PRIMARY KEY, "purchaseId" TEXT NOT NULL REFERENCES "LabPurchase"(id), "environmentId" TEXT NOT NULL REFERENCES "LabEnvironment"(id),
 "originalPaymentId" TEXT NOT NULL REFERENCES "LabSettlement"(id), "authorizedBy" TEXT NOT NULL, "amount" TEXT NOT NULL CHECK (amount ~ '^[1-9][0-9]*$'),
 "state" TEXT NOT NULL, "transactionId" TEXT UNIQUE REFERENCES "LabTransaction"(id), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "LabRefund_purchaseId_idx" ON "LabRefund"("purchaseId");
