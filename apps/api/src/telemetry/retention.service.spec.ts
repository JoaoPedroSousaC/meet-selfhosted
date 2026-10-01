import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { RetentionService } from './retention.service';

const prisma = new PrismaClient();

const ROOM_SID = `RM_retencao_${Date.now()}`;
const NOW = new Date('2026-10-01T15:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function service(days: number): RetentionService {
  return new RetentionService(
    prisma as unknown as PrismaService,
    { get: () => days } as unknown as ConfigService,
  );
}

const origin = {
  roomName: 'abc-defg-hij',
  roomSid: ROOM_SID,
  participantSid: 'PA_1',
  identity: 'u1',
};

async function sampleAt(daysAgo: number): Promise<void> {
  await prisma.participantSample.create({
    data: { ...origin, id: randomUUID(), at: new Date(NOW.getTime() - daysAgo * DAY_MS) },
  });
}

async function cleanup(): Promise<void> {
  await prisma.participantSample.deleteMany({ where: { roomSid: ROOM_SID } });
  await prisma.participantEvent.deleteMany({ where: { roomSid: ROOM_SID } });
}

beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('RetentionService', () => {
  it('apaga as amostras mais antigas que a retenção e mantém as novas', async () => {
    await sampleAt(6);
    await sampleAt(4);

    await service(5).purge(NOW);

    const left = await prisma.participantSample.findMany({ where: { roomSid: ROOM_SID } });
    expect(left).toHaveLength(1);
    expect(left[0]?.at).toEqual(new Date(NOW.getTime() - 4 * DAY_MS));
  });

  it('respeita a retenção configurada', async () => {
    await sampleAt(4);
    await service(3).purge(NOW);
    expect(await prisma.participantSample.count({ where: { roomSid: ROOM_SID } })).toBe(0);
  });

  it('nunca apaga eventos', async () => {
    // O histórico de quedas e de trocas de aparelho é permanente.
    await prisma.participantEvent.create({
      data: {
        ...origin,
        id: randomUUID(),
        name: 'Ana',
        type: 'reconnecting',
        data: {},
        occurredAt: new Date(NOW.getTime() - 400 * DAY_MS),
      },
    });

    await service(5).purge(NOW);

    expect(await prisma.participantEvent.count({ where: { roomSid: ROOM_SID } })).toBe(1);
  });

  it('informa o corte', () => {
    expect(service(5).cutoff(NOW)).toEqual(new Date(NOW.getTime() - 5 * DAY_MS));
  });
});
