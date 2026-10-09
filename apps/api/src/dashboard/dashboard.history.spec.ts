import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import type { LivekitService } from '../livekit/livekit.service';
import type { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

const prisma = new PrismaClient();
// Os eventos passam por um espião: o histórico tem que buscar a página
// inteira de uma vez, não uma consulta por reunião.
const findEvents = jest.fn((args: Parameters<typeof prisma.participantEvent.findMany>[0]) =>
  prisma.participantEvent.findMany(args),
);
const db = {
  meetingSession: prisma.meetingSession,
  room: prisma.room,
  participantEvent: { findMany: findEvents },
};
const service = new DashboardService({} as LivekitService, db as unknown as PrismaService);

const STAMP = Date.now();
const SID = `RM_historico_${STAMP}`;
const SID_A = `RM_historico_a_${STAMP}`;
const SID_B = `RM_historico_b_${STAMP}`;
const SLUG_A = `hst-${STAMP}`;
const SLUG_B = `sem-sala-${STAMP}`;
const EMAIL = `historico-${STAMP}@teste.local`;
// Identidades únicas: outros specs contam participações por identity no mesmo banco.
const ANA = `u-ana-historico-${STAMP}`;
const BRUNO = `u-bruno-historico-${STAMP}`;
const GUEST = `guest:historico-${STAMP}`;

// Num ano distante, longe do que os outros specs gravam no mesmo banco.
const A_START = new Date('2097-03-14T15:00:00.000Z');
const B_START = new Date('2097-03-14T17:00:00.000Z');
const minutes = (base: Date, m: number): Date => new Date(base.getTime() + m * 60_000);

async function event(
  roomSid: string,
  identity: string,
  type: string,
  occurredAt: Date,
  data: Record<string, unknown> = {},
): Promise<void> {
  await prisma.participantEvent.create({
    data: {
      id: randomUUID(),
      roomName: roomSid === SID_A ? SLUG_A : SLUG_B,
      roomSid,
      participantSid: `PA_${identity}`,
      identity,
      name: identity,
      type,
      data: data as object,
      occurredAt,
    },
  });
}

async function cleanup(): Promise<void> {
  await prisma.participantEvent.deleteMany({ where: { roomSid: { in: [SID_A, SID_B] } } });
  await prisma.meetingSession.deleteMany({ where: { roomSid: { in: [SID, SID_A, SID_B] } } });
  await prisma.room.deleteMany({ where: { slug: SLUG_A } });
  await prisma.user.deleteMany({ where: { email: EMAIL } });
}

beforeAll(async () => {
  await cleanup();
  const user = await prisma.user.create({
    data: { email: EMAIL, passwordHash: 'x', name: 'Quem criou' },
  });
  await prisma.room.create({ data: { slug: SLUG_A, name: 'Daily do time', createdById: user.id } });

  await prisma.meetingSession.create({
    data: {
      roomSid: SID_A,
      roomName: SLUG_A,
      startedAt: A_START,
      endedAt: minutes(A_START, 60),
      peakParticipants: 2,
      participations: {
        create: [
          {
            identity: ANA,
            name: 'Ana Ribeiro',
            participantSid: 'PA_ana',
            joinedAt: A_START,
            leftAt: minutes(A_START, 60),
          },
          {
            identity: GUEST,
            name: 'Visitante',
            participantSid: 'PA_guest',
            origin: 'GUEST',
            joinedAt: minutes(A_START, 1),
            leftAt: minutes(A_START, 60),
          },
        ],
      },
    },
  });
  await prisma.meetingSession.create({
    data: {
      roomSid: SID_B,
      roomName: SLUG_B,
      startedAt: B_START,
      endedAt: minutes(B_START, 30),
      peakParticipants: 1,
      participations: {
        create: [
          {
            identity: BRUNO,
            name: 'Bruno Lima',
            participantSid: 'PA_bruno',
            joinedAt: B_START,
            leftAt: minutes(B_START, 30),
          },
        ],
      },
    },
  });

  // Reunião A: os dois caem juntos (coletiva); Ana no computador, o convidado no celular.
  await event(SID_A, ANA, 'client_info', minutes(A_START, 0.1), { mobile: false });
  await event(SID_A, GUEST, 'client_info', minutes(A_START, 1.1), { mobile: true });
  await event(SID_A, ANA, 'reconnecting', minutes(A_START, 20));
  await event(SID_A, ANA, 'reconnected', minutes(A_START, 20.2));
  await event(SID_A, GUEST, 'reconnecting', minutes(A_START, 20.5));
  await event(SID_A, GUEST, 'reconnected', minutes(A_START, 21));
  // Reunião B: Bruno cai sozinho e nunca mandou client_info.
  await event(SID_B, BRUNO, 'reconnecting', minutes(B_START, 10));
  await event(SID_B, BRUNO, 'reconnected', minutes(B_START, 11));
});

beforeEach(() => findEvents.mockClear());

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('DashboardService.history', () => {
  it('inclui o roomSid, que é o que liga a reunião ao detalhe de conexão', async () => {
    const session = await prisma.meetingSession.create({
      // No futuro distante: garante que entra nas 50 mais recentes.
      data: { roomSid: SID, roomName: 'abc-defg-hij', startedAt: new Date('2099-01-01T00:00:00Z') },
    });

    const history = await service.history();

    expect(history.find((m) => m.id === session.id)?.roomSid).toBe(SID);
  });

  it('conta as quedas e as coletivas de cada reunião, e as de cada pessoa', async () => {
    const history = await service.history({ before: minutes(B_START, 1), limit: 2 });

    const a = history.find((m) => m.roomSid === SID_A);
    const b = history.find((m) => m.roomSid === SID_B);
    expect(a).toMatchObject({ drops: 2, collectiveDrops: 1 });
    expect(a?.participations).toEqual([
      expect.objectContaining({ identity: ANA, drops: 1, mobile: false }),
      expect.objectContaining({ identity: GUEST, drops: 1, mobile: true, isGuest: true }),
    ]);
    expect(b).toMatchObject({ drops: 1, collectiveDrops: 0 });
    expect(b?.participations).toEqual([
      expect.objectContaining({ identity: BRUNO, drops: 1, mobile: null }),
    ]);
  });

  it('busca os eventos de todas as reuniões da página numa consulta só', async () => {
    const history = await service.history({ before: minutes(B_START, 1), limit: 2 });

    expect(history.map((m) => m.roomSid)).toEqual([SID_B, SID_A]);
    expect(findEvents).toHaveBeenCalledTimes(1);
  });

  it('com before, devolve só as reuniões que começaram antes', async () => {
    const history = await service.history({ before: B_START, limit: 1 });

    expect(history.map((m) => m.roomSid)).toEqual([SID_A]);
  });

  it('traz o nome que deram à sala, ou null quando a sala não existe', async () => {
    const history = await service.history({ before: minutes(B_START, 1), limit: 2 });

    expect(history.find((m) => m.roomSid === SID_A)?.title).toBe('Daily do time');
    expect(history.find((m) => m.roomSid === SID_B)?.title).toBeNull();
  });
});
