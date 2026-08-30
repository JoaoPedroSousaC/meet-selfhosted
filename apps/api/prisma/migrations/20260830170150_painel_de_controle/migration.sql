-- CreateEnum
CREATE TYPE "ParticipationOrigin" AS ENUM ('MEMBER', 'GUEST');

-- CreateEnum
CREATE TYPE "FechamentoParticipacao" AS ENUM ('OBSERVED', 'RECONCILED');

-- CreateTable
CREATE TABLE "RoomEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "roomSid" TEXT,
    "identity" TEXT,
    "payload" JSONB NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoomEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingSession" (
    "id" TEXT NOT NULL,
    "roomName" TEXT NOT NULL,
    "roomSid" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "peakParticipants" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MeetingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Participation" (
    "id" TEXT NOT NULL,
    "meetingSessionId" TEXT NOT NULL,
    "identity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "participantSid" TEXT NOT NULL,
    "userId" TEXT,
    "origin" "ParticipationOrigin" NOT NULL DEFAULT 'MEMBER',
    "joinedAt" TIMESTAMP(3) NOT NULL,
    "leftAt" TIMESTAMP(3),
    "durationSeconds" INTEGER,
    "closedBy" "FechamentoParticipacao",

    CONSTRAINT "Participation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RoomEvent_eventId_key" ON "RoomEvent"("eventId");

-- CreateIndex
CREATE INDEX "RoomEvent_roomName_occurredAt_idx" ON "RoomEvent"("roomName", "occurredAt");

-- CreateIndex
CREATE INDEX "RoomEvent_type_idx" ON "RoomEvent"("type");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingSession_roomSid_key" ON "MeetingSession"("roomSid");

-- CreateIndex
CREATE INDEX "MeetingSession_roomName_startedAt_idx" ON "MeetingSession"("roomName", "startedAt");

-- CreateIndex
CREATE INDEX "MeetingSession_endedAt_idx" ON "MeetingSession"("endedAt");

-- CreateIndex
CREATE INDEX "Participation_identity_idx" ON "Participation"("identity");

-- CreateIndex
CREATE INDEX "Participation_leftAt_idx" ON "Participation"("leftAt");

-- CreateIndex
CREATE UNIQUE INDEX "Participation_meetingSessionId_participantSid_key" ON "Participation"("meetingSessionId", "participantSid");

-- AddForeignKey
ALTER TABLE "Participation" ADD CONSTRAINT "Participation_meetingSessionId_fkey" FOREIGN KEY ("meetingSessionId") REFERENCES "MeetingSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
