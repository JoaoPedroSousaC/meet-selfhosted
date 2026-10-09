import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { emptySample } from '@meet/shared';
import type { PrismaService } from '../prisma/prisma.service';
import type { TelemetryBatchDto } from './dto/telemetry-batch.dto';
import { TelemetryService } from './telemetry.service';

// Integração contra o Postgres real: o que importa aqui é a chave primária
// vinda do cliente e o skipDuplicates, que um mock não exercitaria.
const prisma = new PrismaClient();
const service = new TelemetryService(prisma as unknown as PrismaService);

const ROOM_SID = `RM_ingestao_${Date.now()}`;
const NOW = new Date('2026-10-01T15:00:00.000Z');
const claims = { sub: 'guest:ingestao', name: 'Visitante', room: 'abc-defg-hij' };

function batch(over: Partial<TelemetryBatchDto> = {}): TelemetryBatchDto {
  return {
    sentAt: NOW.toISOString(),
    roomSid: ROOM_SID,
    participantSid: 'PA_1',
    events: [],
    samples: [],
    ...over,
  };
}

async function cleanup(): Promise<void> {
  await prisma.participantEvent.deleteMany({ where: { roomSid: ROOM_SID } });
  await prisma.participantSample.deleteMany({ where: { roomSid: ROOM_SID } });
}

beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('TelemetryService', () => {
  it('grava o evento com identity, nome e sala vindos do token', async () => {
    await service.ingest(
      claims,
      batch({
        events: [
          {
            id: randomUUID(),
            type: 'device_changed',
            at: NOW.toISOString(),
            data: { kind: 'microphone', from: 'c3po', to: 'xpto' },
          },
        ],
      }),
      NOW,
    );

    const [saved] = await prisma.participantEvent.findMany({ where: { roomSid: ROOM_SID } });
    expect(saved?.identity).toBe('guest:ingestao');
    expect(saved?.name).toBe('Visitante');
    expect(saved?.roomName).toBe('abc-defg-hij');
    expect(saved?.type).toBe('device_changed');
    expect(saved?.data).toEqual({ kind: 'microphone', from: 'c3po', to: 'xpto' });
    expect(saved?.receivedAt).toEqual(NOW);
  });

  it('grava a amostra com os números', async () => {
    await service.ingest(
      claims,
      batch({
        samples: [
          { ...emptySample(randomUUID(), NOW.toISOString()), quality: 'good', rttMs: 42, upLossPct: 1.5 },
        ],
      }),
      NOW,
    );

    const [saved] = await prisma.participantSample.findMany({ where: { roomSid: ROOM_SID } });
    expect(saved?.identity).toBe('guest:ingestao');
    expect(saved?.quality).toBe('good');
    expect(saved?.rttMs).toBe(42);
    expect(saved?.upLossPct).toBe(1.5);
    expect(saved?.sendKbps).toBeNull();
  });

  it('corrige o relógio adiantado do navegador', async () => {
    // O relógio do cliente está 1 h à frente. O evento aconteceu 30 s antes do
    // envio — e é isso que tem que ficar gravado, no relógio do servidor.
    const clientNow = new Date(NOW.getTime() + 3_600_000);
    await service.ingest(
      claims,
      batch({
        sentAt: clientNow.toISOString(),
        events: [
          {
            id: randomUUID(),
            type: 'reconnecting',
            at: new Date(clientNow.getTime() - 30_000).toISOString(),
            data: {},
          },
        ],
      }),
      NOW,
    );

    const [saved] = await prisma.participantEvent.findMany({ where: { roomSid: ROOM_SID } });
    expect(saved?.occurredAt).toEqual(new Date(NOW.getTime() - 30_000));
  });

  it('nunca grava no futuro', async () => {
    await service.ingest(
      claims,
      batch({
        samples: [emptySample(randomUUID(), new Date(NOW.getTime() + 300_000).toISOString())],
      }),
      NOW,
    );

    const [saved] = await prisma.participantSample.findMany({ where: { roomSid: ROOM_SID } });
    expect(saved?.at).toEqual(NOW);
  });

  it('reenviar o mesmo lote não duplica', async () => {
    // A rede caiu depois de o servidor gravar: o navegador não viu o 204 e
    // manda tudo de novo. Duplicar aqui inflaria a contagem de quedas.
    const same = batch({
      events: [{ id: randomUUID(), type: 'reconnecting', at: NOW.toISOString(), data: {} }],
      samples: [emptySample(randomUUID(), NOW.toISOString())],
    });

    await service.ingest(claims, same, NOW);
    await service.ingest(claims, same, new Date(NOW.getTime() + 20_000));

    expect(await prisma.participantEvent.count({ where: { roomSid: ROOM_SID } })).toBe(1);
    expect(await prisma.participantSample.count({ where: { roomSid: ROOM_SID } })).toBe(1);
  });
});

describe('TelemetryService — rede pública', () => {
  // Um serviço novo por teste: a última rede vista fica em memória, e o que
  // um teste viu não pode vazar para o outro.
  const fresh = (): TelemetryService => new TelemetryService(prisma as unknown as PrismaService);
  const later = (seconds: number): Date => new Date(NOW.getTime() + seconds * 1000);

  async function networks(): Promise<unknown[]> {
    const rows = await prisma.participantEvent.findMany({
      where: { roomSid: ROOM_SID, type: 'public_network_changed' },
      orderBy: { occurredAt: 'asc' },
    });
    return rows.map((row) => row.data);
  }

  it('registra a rede na primeira vez que a vê, sem guardar o IP inteiro', async () => {
    await fresh().ingest(claims, batch(), NOW, '187.45.1.203');

    expect(await networks()).toEqual([{ from: null, to: '187.45.1.x' }]);
  });

  it('registra a troca quando o IP passa para outra rede', async () => {
    const service = fresh();
    await service.ingest(claims, batch(), NOW, '187.45.1.203');
    await service.ingest(claims, batch(), later(10), '189.12.3.40');

    expect(await networks()).toEqual([
      { from: null, to: '187.45.1.x' },
      { from: '187.45.1.x', to: '189.12.3.x' },
    ]);
  });

  it('não repete enquanto a rede é a mesma', async () => {
    // A operadora troca o último número sem a pessoa mudar de rede.
    const service = fresh();
    await service.ingest(claims, batch(), NOW, '187.45.1.203');
    await service.ingest(claims, batch(), later(10), '187.45.1.17');

    expect(await networks()).toHaveLength(1);
  });

  it('lembra da rede depois que a API reinicia', async () => {
    await fresh().ingest(claims, batch(), NOW, '187.45.1.203');
    await fresh().ingest(claims, batch(), later(10), '187.45.1.203');

    expect(await networks()).toHaveLength(1);
  });

  it('sem IP, não registra rede', async () => {
    await fresh().ingest(claims, batch(), NOW);

    expect(await networks()).toEqual([]);
  });
});
