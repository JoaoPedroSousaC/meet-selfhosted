-- CreateTable
CREATE TABLE "JoinFailure" (
    "id" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "identity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "message" TEXT,
    "elapsedMs" INTEGER,
    "online" BOOLEAN,
    "network" TEXT,
    "client" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JoinFailure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JoinFailure_occurredAt_idx" ON "JoinFailure"("occurredAt");
