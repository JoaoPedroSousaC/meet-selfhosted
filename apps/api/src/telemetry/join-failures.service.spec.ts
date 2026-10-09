import { PrismaClient } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { JoinFailuresService } from './join-failures.service';

// Integração contra o Postgres real, como o resto da telemetria.
const prisma = new PrismaClient();
const service = new JoinFailuresService(prisma as unknown as PrismaService);

const ROOM = `sala-falhas-${Date.now()}`;
const NOW = new Date('2026-10-09T15:00:00.000Z');
const claims = { sub: 'guest:falha', name: 'Visitante', room: ROOM };
const report = {
  reason: 'ServerUnreachable',
  message: 'could not establish signal connection',
  elapsedMs: 15_000,
  online: true,
  client: { browser: 'Chrome 141', os: 'Windows', mobile: false },
};

async function cleanup(): Promise<void> {
  await prisma.joinFailure.deleteMany({ where: { roomName: ROOM } });
}

beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('JoinFailuresService', () => {
  it('grava quem tentou, de onde e por quê, com a pessoa vinda do token', async () => {
    await service.record(claims, report, NOW, '187.45.1.203');

    const [saved] = await prisma.joinFailure.findMany({ where: { roomName: ROOM } });
    expect(saved).toMatchObject({
      roomName: ROOM,
      identity: 'guest:falha',
      name: 'Visitante',
      reason: 'ServerUnreachable',
      elapsedMs: 15_000,
      online: true,
      network: '187.45.1.x',
      occurredAt: NOW,
    });
    expect(saved?.client).toEqual(report.client);
  });

  it('lista as das últimas 24 h, mais recentes primeiro', async () => {
    const hoursAgo = (h: number): Date => new Date(NOW.getTime() - h * 3_600_000);
    await service.record(claims, { ...report, reason: 'Antiga' }, hoursAgo(30));
    await service.record(claims, { ...report, reason: 'Primeira' }, hoursAgo(5));
    await service.record(claims, { ...report, reason: 'Segunda' }, hoursAgo(1));

    const recent = (await service.recent(NOW)).filter((f) => f.roomName === ROOM);

    expect(recent.map((f) => f.reason)).toEqual(['Segunda', 'Primeira']);
    expect(recent[0]).toMatchObject({
      name: 'Visitante',
      isGuest: true,
      at: hoursAgo(1).toISOString(),
      network: null,
    });
  });
});
