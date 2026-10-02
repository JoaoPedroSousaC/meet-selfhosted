import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { MeetingService } from './meeting.service';

// Integração contra o Postgres real, como as outras leituras do painel.
const prisma = new PrismaClient();
const service = new MeetingService(prisma as unknown as PrismaService);

const SID = `RM_reuniao_${Date.now()}`;
const ROOM = 'abc-defg-hij';
const NOW = new Date('2026-10-01T15:00:00.000Z');
const ago = (seconds: number): Date => new Date(NOW.getTime() - seconds * 1000);

async function event(identity: string, type: string, secondsAgo: number): Promise<void> {
  await prisma.participantEvent.create({
    data: {
      id: randomUUID(),
      roomName: ROOM,
      roomSid: SID,
      participantSid: `PA_${identity}`,
      identity,
      name: `Nome de ${identity}`,
      type,
      data: {},
      occurredAt: ago(secondsAgo),
    },
  });
}

async function meeting(endedSecondsAgo: number | null): Promise<void> {
  await prisma.meetingSession.create({
    data: {
      roomSid: SID,
      roomName: ROOM,
      startedAt: ago(3600),
      endedAt: endedSecondsAgo === null ? null : ago(endedSecondsAgo),
      participations: {
        create: ['u-ana', 'u-bruno', 'guest:abc'].map((identity, i) => ({
          identity,
          name: identity === 'guest:abc' ? 'Visitante' : `Nome de ${identity}`,
          participantSid: `PA_${identity}`,
          origin: identity.startsWith('guest:') ? ('GUEST' as const) : ('MEMBER' as const),
          joinedAt: ago(3500 - i * 10),
          leftAt: endedSecondsAgo === null ? null : ago(endedSecondsAgo),
        })),
      },
    },
  });
}

async function cleanup(): Promise<void> {
  await prisma.participantEvent.deleteMany({ where: { roomSid: SID } });
  await prisma.meetingSession.deleteMany({ where: { roomSid: SID } });
}

beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('MeetingService.meeting', () => {
  it('monta uma faixa por pessoa e acha a queda coletiva', async () => {
    await meeting(60);
    await event('u-ana', 'reconnecting', 1200);
    await event('u-ana', 'reconnected', 1188);
    await event('u-bruno', 'reconnecting', 1170);
    await event('u-bruno', 'reconnected', 1150);
    await event('guest:abc', 'reconnecting', 300);
    await event('guest:abc', 'reconnected', 290);

    const view = await service.meeting(SID, NOW);

    expect(view).toMatchObject({
      roomName: ROOM,
      roomSid: SID,
      startedAt: ago(3600).toISOString(),
      endedAt: ago(60).toISOString(),
      live: false,
    });
    expect(view.lanes.map((l) => l.name)).toEqual(['Nome de u-ana', 'Nome de u-bruno', 'Visitante']);
    expect(view.lanes[2]?.isGuest).toBe(true);
    expect(view.lanes[0]?.drops).toEqual([
      { from: ago(1200).toISOString(), to: ago(1188).toISOString() },
    ]);

    expect(view.incidents).toEqual([
      {
        kind: 'coletiva',
        from: ago(1200).toISOString(),
        to: ago(1150).toISOString(),
        people: [
          { identity: 'u-ana', name: 'Nome de u-ana' },
          { identity: 'u-bruno', name: 'Nome de u-bruno' },
        ],
        present: 3,
      },
      {
        kind: 'individual',
        from: ago(300).toISOString(),
        to: ago(290).toISOString(),
        people: [{ identity: 'guest:abc', name: 'Visitante' }],
        present: 3,
      },
    ]);
  });

  it('reunião em andamento vai até agora e continua atualizando', async () => {
    await meeting(null);
    await event('u-ana', 'reconnecting', 30);

    const view = await service.meeting(SID, NOW);

    expect(view.live).toBe(true);
    expect(view.endedAt).toBeNull();
    expect(view.lanes[0]?.presence[0]?.to).toBe(NOW.toISOString());
    expect(view.lanes[0]?.drops).toEqual([{ from: ago(30).toISOString(), to: NOW.toISOString() }]);
  });

  it('responde 404 para reunião sem nenhum registro', async () => {
    await expect(service.meeting(SID, NOW)).rejects.toBeInstanceOf(NotFoundException);
  });
});
