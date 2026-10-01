-- CreateTable
CREATE TABLE "ParticipantEvent" (
    "id" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "roomSid" TEXT NOT NULL,
    "participantSid" TEXT NOT NULL,
    "identity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParticipantEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipantSample" (
    "id" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "roomSid" TEXT NOT NULL,
    "participantSid" TEXT NOT NULL,
    "identity" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "quality" TEXT,
    "rttMs" INTEGER,
    "availableOutKbps" INTEGER,
    "sendKbps" INTEGER,
    "recvKbps" INTEGER,
    "upLossPct" DOUBLE PRECISION,
    "downLossPct" DOUBLE PRECISION,
    "jitterMs" INTEGER,
    "micLevel" DOUBLE PRECISION,
    "audioConcealedPct" DOUBLE PRECISION,
    "camWidth" INTEGER,
    "camHeight" INTEGER,
    "camFps" INTEGER,
    "limitation" TEXT,
    "screenWidth" INTEGER,
    "screenHeight" INTEGER,
    "screenFps" INTEGER,
    "freezeCount" INTEGER,
    "freezeMs" INTEGER,

    CONSTRAINT "ParticipantSample_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ParticipantEvent_roomSid_identity_occurredAt_idx" ON "ParticipantEvent"("roomSid", "identity", "occurredAt");

-- CreateIndex
CREATE INDEX "ParticipantSample_roomSid_identity_at_idx" ON "ParticipantSample"("roomSid", "identity", "at");

-- CreateIndex
CREATE INDEX "ParticipantSample_at_idx" ON "ParticipantSample"("at");
