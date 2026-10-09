import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { LivekitService } from '../livekit/livekit.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ConnectionsService } from './connections.service';
import type { RetentionService } from './retention.service';

const prisma = new PrismaClient();
const livekit = { listRooms: jest.fn(), listParticipants: jest.fn() };
const DAY_MS = 24 * 60 * 60 * 1000;
const retention = { cutoff: (now: Date): Date => new Date(now.getTime() - 5 * DAY_MS) };

const service = new ConnectionsService(
  livekit as unknown as LivekitService,
  prisma as unknown as PrismaService,
  retention as unknown as RetentionService,
);

const SID = `RM_leitura_${Date.now()}`;
const ROOM = 'abc-defg-hij';
const NOW = new Date('2026-10-01T15:00:00.000Z');
const ago = (seconds: number): Date => new Date(NOW.getTime() - seconds * 1000);

type Fields = Record<string, string | number | boolean | null>;

async function event(
  identity: string,
  type: string,
  data: Fields,
  secondsAgo: number,
  roomSid = SID,
): Promise<void> {
  await prisma.participantEvent.create({
    data: {
      id: randomUUID(),
      roomName: ROOM,
      roomSid,
      participantSid: `PA_${identity}`,
      identity,
      name: `Nome de ${identity}`,
      type,
      data,
      occurredAt: ago(secondsAgo),
      receivedAt: ago(secondsAgo),
    },
  });
}

async function sample(
  identity: string,
  secondsAgo: number,
  measures: { quality?: string; rttMs?: number } = {},
  roomSid = SID,
): Promise<void> {
  await prisma.participantSample.create({
    data: {
      id: randomUUID(),
      roomName: ROOM,
      roomSid,
      participantSid: `PA_${identity}`,
      identity,
      at: ago(secondsAgo),
      ...measures,
    },
  });
}

function inTheRoom(...identities: string[]): void {
  livekit.listParticipants.mockResolvedValue(
    identities.map((identity) => ({
      identity,
      name: `Nome de ${identity}`,
      sid: `PA_${identity}`,
    })),
  );
}

async function cleanup(): Promise<void> {
  await prisma.participantEvent.deleteMany({ where: { roomSid: { startsWith: SID } } });
  await prisma.participantSample.deleteMany({ where: { roomSid: { startsWith: SID } } });
  await prisma.meetingSession.deleteMany({ where: { roomSid: { startsWith: SID } } });
}

beforeEach(async () => {
  await cleanup();
  livekit.listRooms
    .mockReset()
    .mockResolvedValue([{ name: ROOM, sid: SID, creationTime: BigInt(1_790_000_000) }]);
  livekit.listParticipants.mockReset().mockResolvedValue([]);
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('ConnectionsService.live', () => {
  it('junta quem está na sala com a última telemetria de cada um', async () => {
    inTheRoom('u-ana');
    await event('u-ana', 'client_info', { browser: 'Chrome 126', os: 'macOS' }, 300);
    await event('u-ana', 'device_changed', { kind: 'microphone', from: null, to: 'c3po' }, 290);
    await event('u-ana', 'device_changed', { kind: 'microphone', from: 'c3po', to: 'xpto' }, 60);
    await event('u-ana', 'reconnecting', {}, 50);
    await event('u-ana', 'reconnected', { durationMs: 5000 }, 45);
    await sample('u-ana', 15, { quality: 'good', rttMs: 99 });
    await sample('u-ana', 5, { quality: 'good', rttMs: 42 });

    const [room] = await service.live(NOW);
    const ana = room?.people[0];

    expect(room?.name).toBe(ROOM);
    expect(ana?.name).toBe('Nome de u-ana');
    expect(ana?.status).toBe('boa');
    expect(ana?.devices.microphone).toBe('xpto');
    expect(ana?.drops).toBe(1);
    expect(ana?.client).toEqual({ browser: 'Chrome 126', os: 'macOS' });
    expect(ana?.sample?.rttMs).toBe(42);
    expect(ana?.lastReportAt).toBe(ago(5).toISOString());
    // O id da amostra é detalhe de armazenamento; não vai para a tela.
    expect(ana?.sample).not.toHaveProperty('id');
  });

  it('traz a latência das últimas 12 amostras, da mais antiga para a mais nova', async () => {
    inTheRoom('u-ana');
    // 14 leituras, uma a cada 10 s; a 3ª mais nova veio sem RTT.
    for (let i = 0; i < 14; i += 1) {
      const secondsAgo = (13 - i) * 10 + 5;
      await sample(
        'u-ana',
        secondsAgo,
        i === 11 ? { quality: 'good' } : { quality: 'good', rttMs: 100 + i },
      );
    }

    const [room] = await service.live(NOW);
    const ana = room?.people[0];

    expect(ana?.recentRtt).toEqual([102, 103, 104, 105, 106, 107, 108, 109, 110, null, 112, 113]);
    // A última continua sendo a amostra da linha.
    expect(ana?.sample?.rttMs).toBe(113);
    expect(ana?.lastReportAt).toBe(ago(5).toISOString());
  });

  it('sem amostras, a latência recente vem vazia', async () => {
    inTheRoom('u-bruno');
    const [room] = await service.live(NOW);
    expect(room?.people[0]?.recentRtt).toEqual([]);
  });

  it('diz o tipo e a velocidade da rede pela última troca', async () => {
    inTheRoom('u-ana', 'u-bruno');
    await event('u-ana', 'client_info', { browser: 'Chrome 141', network: '4g' }, 120);
    await event(
      'u-ana',
      'network_changed',
      { fromType: null, toType: 'wifi', fromSpeed: '4g', toSpeed: '4g' },
      60,
    );
    await event('u-bruno', 'client_info', { browser: 'Chrome 141', network: '3g' }, 120);

    const [room] = await service.live(NOW);
    const byName = Object.fromEntries((room?.people ?? []).map((p) => [p.identity, p]));

    expect(byName['u-ana']?.network).toEqual({ type: 'wifi', speed: '4g' });
    expect(byName['u-bruno']?.network).toEqual({ type: null, speed: '3g' });
  });

  it('quem recarregou depois de uma queda volta a aparecer como boa', async () => {
    inTheRoom('u-ana');
    await event('u-ana', 'reconnecting', {}, 90);
    await event('u-ana', 'disconnected', { reason: 'SIGNAL_CLOSE' }, 60);
    await event('u-ana', 'client_info', { browser: 'Chrome 126' }, 30);
    await sample('u-ana', 5, { quality: 'good' });

    const [room] = await service.live(NOW);
    expect(room?.people[0]).toMatchObject({ status: 'boa', drops: 1 });
  });

  it('traz o nome que deram à sala, além do código', async () => {
    const slug = `nome-${Date.now()}`;
    const owner = await prisma.user.create({
      data: { email: `${slug}@teste.local`, passwordHash: 'x', name: 'Dona da sala' },
    });
    await prisma.room.create({ data: { slug, name: 'Planejamento semanal', createdById: owner.id } });
    livekit.listRooms.mockResolvedValue([
      { name: slug, sid: SID, creationTime: BigInt(1_790_000_000) },
    ]);
    try {
      const [room] = await service.live(NOW);
      expect(room?.name).toBe(slug);
      expect(room?.title).toBe('Planejamento semanal');
    } finally {
      await prisma.room.deleteMany({ where: { slug } });
      await prisma.user.deleteMany({ where: { id: owner.id } });
    }
  });

  it('marca sem-telemetria quem está na sala e nunca reportou', async () => {
    inTheRoom('u-bruno');
    const [room] = await service.live(NOW);
    expect(room?.people[0]).toMatchObject({
      status: 'sem-telemetria',
      sample: null,
      lastReportAt: null,
      drops: 0,
    });
  });

  it('marca caiu quem parou de reportar', async () => {
    inTheRoom('u-ana');
    await sample('u-ana', 40, { quality: 'good' });
    const [room] = await service.live(NOW);
    expect(room?.people[0]?.status).toBe('caiu');
  });

  it('marca segundo-plano quem parou de reportar depois de a tela sair de vista', async () => {
    inTheRoom('u-ana');
    await sample('u-ana', 45, { quality: 'good' });
    await event('u-ana', 'page_hidden', {}, 42);
    const [room] = await service.live(NOW);
    expect(room?.people[0]?.status).toBe('segundo-plano');
  });

  it('marca instavel quem reporta qualidade ruim', async () => {
    inTheRoom('u-ana');
    await sample('u-ana', 5, { quality: 'poor' });
    const [room] = await service.live(NOW);
    expect(room?.people[0]?.status).toBe('instavel');
  });

  it('deixa o observador invisível fora da lista', async () => {
    inTheRoom('u-ana', 'observer:u-admin');
    const [room] = await service.live(NOW);
    expect(room?.people.map((p) => p.identity)).toEqual(['u-ana']);
  });

  it('marca convidado', async () => {
    inTheRoom('guest:abc');
    const [room] = await service.live(NOW);
    expect(room?.people[0]?.isGuest).toBe(true);
  });

  it('não mistura a telemetria da mesma pessoa em outra reunião', async () => {
    inTheRoom('u-ana');
    await sample('u-ana', 5, { quality: 'poor', rttMs: 900 }, `${SID}_outra`);
    await event('u-ana', 'reconnecting', {}, 5, `${SID}_outra`);

    const [room] = await service.live(NOW);
    expect(room?.people[0]).toMatchObject({ status: 'sem-telemetria', drops: 0, sample: null });
  });
});

describe('ConnectionsService.detail', () => {
  it('devolve a linha do tempo e as amostras em ordem', async () => {
    await event('u-ana', 'reconnected', { durationMs: 5000 }, 45);
    await event('u-ana', 'reconnecting', {}, 50);
    await sample('u-ana', 5, { rttMs: 42 });
    await sample('u-ana', 15, { rttMs: 99 });

    const detail = await service.detail(SID, 'u-ana', NOW);

    expect(detail.roomName).toBe(ROOM);
    expect(detail.name).toBe('Nome de u-ana');
    expect(detail.events.map((e) => e.type)).toEqual(['reconnecting', 'reconnected']);
    expect(detail.events[1]?.data).toEqual({ durationMs: 5000 });
    expect(detail.samples.map((s) => s.rttMs)).toEqual([99, 42]);
    expect(detail.drops).toBe(1);
    expect(detail.samplesExpired).toBe(false);
  });

  it('diz a rede pública atual e quantas vezes a pessoa trocou de rede', async () => {
    await event('u-ana', 'public_network_changed', { from: null, to: '187.45.1.x' }, 120);
    await event('u-ana', 'public_network_changed', { from: '187.45.1.x', to: '189.12.3.x' }, 60);

    const detail = await service.detail(SID, 'u-ana', NOW);
    inTheRoom('u-ana');
    const [room] = await service.live(NOW);

    expect(detail.publicNetwork).toBe('189.12.3.x');
    expect(detail.networkChanges).toBe(1);
    expect(room?.people[0]?.networkChanges).toBe(1);
  });

  it('responde 404 quando não há nada dessa pessoa nessa reunião', async () => {
    await expect(service.detail(SID, 'u-ninguem', NOW)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('usa a presença registrada pelos webhooks para entrada, saída e nome', async () => {
    await prisma.meetingSession.create({
      data: {
        roomSid: SID,
        roomName: ROOM,
        startedAt: ago(3600),
        endedAt: ago(600),
        participations: {
          create: [
            {
              identity: 'guest:abc',
              name: 'Visitante',
              participantSid: 'PA_1',
              origin: 'GUEST',
              joinedAt: ago(3000),
              leftAt: ago(700),
            },
          ],
        },
      },
    });

    const detail = await service.detail(SID, 'guest:abc', NOW);

    expect(detail).toMatchObject({
      name: 'Visitante',
      isGuest: true,
      joinedAt: ago(3000).toISOString(),
      leftAt: ago(700).toISOString(),
      live: false,
    });
  });

  it('junta numa linha só quem saiu e voltou na mesma reunião', async () => {
    await prisma.meetingSession.create({
      data: {
        roomSid: SID,
        roomName: ROOM,
        startedAt: ago(3600),
        participations: {
          create: [
            {
              identity: 'u-ana',
              name: 'Ana',
              participantSid: 'PA_1',
              joinedAt: ago(3000),
              leftAt: ago(2000),
            },
            { identity: 'u-ana', name: 'Ana', participantSid: 'PA_2', joinedAt: ago(1900) },
          ],
        },
      },
    });

    const detail = await service.detail(SID, 'u-ana', NOW);

    expect(detail.joinedAt).toBe(ago(3000).toISOString());
    expect(detail.leftAt).toBeNull();
    expect(detail.live).toBe(true);
  });

  it('não diz que apagou leituras de quem nunca enviou telemetria', async () => {
    // Reunião anterior à telemetria, ou cliente antigo: só há a presença
    // registrada pelos webhooks. Não houve leitura nenhuma para apagar.
    const tenDays = 10 * 24 * 3600;
    await prisma.meetingSession.create({
      data: {
        roomSid: SID,
        roomName: ROOM,
        startedAt: ago(tenDays),
        endedAt: ago(tenDays - 3600),
        participations: {
          create: [
            {
              identity: 'u-ana',
              name: 'Ana',
              participantSid: 'PA_1',
              joinedAt: ago(tenDays),
              leftAt: ago(tenDays - 3600),
            },
          ],
        },
      },
    });

    const detail = await service.detail(SID, 'u-ana', NOW);

    expect(detail.samples).toEqual([]);
    expect(detail.events).toEqual([]);
    expect(detail.samplesExpired).toBe(false);
  });

  it('avisa quando as amostras já passaram da retenção', async () => {
    const tenDays = 10 * 24 * 3600;
    await prisma.meetingSession.create({
      data: {
        roomSid: SID,
        roomName: ROOM,
        startedAt: ago(tenDays),
        endedAt: ago(tenDays - 3600),
        participations: {
          create: [
            {
              identity: 'u-ana',
              name: 'Ana',
              participantSid: 'PA_1',
              joinedAt: ago(tenDays),
              leftAt: ago(tenDays - 3600),
            },
          ],
        },
      },
    });
    await event('u-ana', 'reconnecting', {}, tenDays - 60);

    const detail = await service.detail(SID, 'u-ana', NOW);

    expect(detail.samples).toEqual([]);
    expect(detail.samplesExpired).toBe(true);
    // Os eventos são permanentes: continuam lá.
    expect(detail.events).toHaveLength(1);
  });
});
