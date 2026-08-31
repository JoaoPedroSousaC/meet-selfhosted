import { PrismaClient } from '@prisma/client';
import type { WebhookEvent } from 'livekit-server-sdk';
import { ProjectionService } from './projection.service';
import type { PrismaService } from '../prisma/prisma.service';

// Integração contra o Postgres real: o valor está no comportamento do banco
// (unicidade, upsert), que um mock não exercitaria.
const prisma = new PrismaClient();
const projection = new ProjectionService(prisma as unknown as PrismaService);

const SID = `RM_teste_${Date.now()}`;
const ROOM = 'abc-defg-hij';

function event(
  type: string,
  seconds: number,
  participant?: { identity: string; name: string; sid: string },
): WebhookEvent {
  return {
    id: `${type}-${seconds}-${participant?.sid ?? ''}`,
    event: type,
    createdAt: BigInt(seconds),
    room: { name: ROOM, sid: SID },
    participant: participant
      ? { identity: participant.identity, name: participant.name, sid: participant.sid }
      : undefined,
  } as unknown as WebhookEvent;
}

const ana = { identity: 'u-ana', name: 'Ana', sid: 'PA_ana' };
const bruno = { identity: 'u-bruno', name: 'Bruno', sid: 'PA_bruno' };
const visitor = { identity: 'guest:abc-123', name: 'Visitante', sid: 'PA_visitante' };
const auditor = { identity: 'observer:u-admin', name: 'Fiscal', sid: 'PA_fiscal' };

async function cleanup(): Promise<void> {
  await prisma.meetingSession.deleteMany({ where: { roomSid: SID } });
}

beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('ProjectionService', () => {
  it('abre a sessão em room_started', async () => {
    await projection.apply(event('room_started', 1000));
    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.roomName).toBe(ROOM);
    expect(s?.endedAt).toBeNull();
  });

  it('registra a entrada e atualiza o pico', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));
    await projection.apply(event('participant_joined', 1020, bruno));

    const s = await prisma.meetingSession.findUnique({
      where: { roomSid: SID },
      include: { participations: true },
    });
    expect(s?.participations).toHaveLength(2);
    expect(s?.peakParticipants).toBe(2);
  });

  it('mantém o pico depois que alguém sai', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));
    await projection.apply(event('participant_joined', 1020, bruno));
    await projection.apply(event('participant_left', 1030, bruno));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(2);
  });

  it('conta o pico mesmo com as duas entradas processadas fora de ordem', async () => {
    // O caso que quebrava: cada entrada, sozinha, só enxerga quem já estava
    // gravado. Processadas ao contrário, nenhuma das duas via a outra.
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1020, bruno));
    await projection.apply(event('participant_joined', 1010, ana));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(2);
  });

  it('conta o pico pelo instante do evento, não pelo do processamento', async () => {
    // Cenário real: os dois estiveram juntos, mas a entrada do segundo chega
    // para processamento depois da saída do primeiro.
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));
    await projection.apply(event('participant_left', 1100, ana));
    await projection.apply(event('participant_joined', 1020, bruno));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(2);
  });

  it('não infla o pico com quem já tinha saído', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));
    await projection.apply(event('participant_left', 1020, ana));
    await projection.apply(event('participant_joined', 1030, bruno));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(1);
  });

  it('fecha a participação com duração ao receber participant_left', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1000, ana));
    await projection.apply(event('participant_left', 1090, ana));

    const p = await prisma.participation.findFirst({ where: { identity: ana.identity } });
    expect(p?.durationSeconds).toBe(90);
    expect(p?.closedBy).toBe('OBSERVED');
  });

  it('marca convidado como GUEST e sem userId', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, visitor));

    const p = await prisma.participation.findFirst({ where: { identity: visitor.identity } });
    expect(p?.origin).toBe('GUEST');
    expect(p?.userId).toBeNull();
  });

  it('marca usuário com conta como MEMBER e guarda o userId', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));

    const p = await prisma.participation.findFirst({ where: { identity: ana.identity } });
    expect(p?.origin).toBe('MEMBER');
    expect(p?.userId).toBe(ana.identity);
  });

  it('ignora o observador invisível: não vira participação nem conta no pico', async () => {
    // Se o hidden gerar webhook, o admin observador NÃO pode poluir a reunião:
    // ele não é participante, é auditoria.
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));
    await projection.apply(event('participant_joined', 1015, auditor));

    const s = await prisma.meetingSession.findUnique({
      where: { roomSid: SID },
      include: { participations: true },
    });
    expect(s?.participations).toHaveLength(1);
    expect(s?.participations[0]?.identity).toBe(ana.identity);
    expect(s?.peakParticipants).toBe(1);
  });

  it('é idempotente: o mesmo participant_joined duas vezes não duplica', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1010, ana));
    await projection.apply(event('participant_joined', 1010, ana));

    expect(await prisma.participation.count({ where: { identity: ana.identity } })).toBe(1);
  });

  it('cria a sessão mesmo se participant_joined chegar antes de room_started', async () => {
    // Webhook não garante ordem; sem isto a entrada seria perdida.
    await projection.apply(event('participant_joined', 1010, ana));
    const s = await prisma.meetingSession.findUnique({
      where: { roomSid: SID },
      include: { participations: true },
    });
    expect(s?.participations).toHaveLength(1);
  });

  it('ignora participant_left de quem nunca entrou', async () => {
    await projection.apply(event('room_started', 1000));
    await expect(projection.apply(event('participant_left', 1090, ana))).resolves.toBeUndefined();
    expect(await prisma.participation.count({ where: { identity: ana.identity } })).toBe(0);
  });

  it('fecha à força as participações abertas em room_finished', async () => {
    await projection.apply(event('room_started', 1000));
    await projection.apply(event('participant_joined', 1000, ana));
    await projection.apply(event('participant_joined', 1000, bruno));
    await projection.apply(event('participant_left', 1030, bruno));
    await projection.apply(event('room_finished', 1100));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.endedAt).toEqual(new Date(1100 * 1000));

    const anaRecord = await prisma.participation.findFirst({ where: { identity: ana.identity } });
    expect(anaRecord?.leftAt).toEqual(new Date(1100 * 1000));
    expect(anaRecord?.closedBy).toBe('RECONCILED');

    const brunoRecord = await prisma.participation.findFirst({
      where: { identity: bruno.identity },
    });
    expect(brunoRecord?.closedBy).toBe('OBSERVED');
    expect(brunoRecord?.durationSeconds).toBe(30);
  });

  it('ignora eventos sem sala', async () => {
    const withoutRoom = {
      id: 'x',
      event: 'room_started',
      createdAt: BigInt(1),
    } as unknown as WebhookEvent;
    await expect(projection.apply(withoutRoom)).resolves.toBeUndefined();
  });
});
