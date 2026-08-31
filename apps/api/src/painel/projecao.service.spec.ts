import { PrismaClient } from '@prisma/client';
import type { WebhookEvent } from 'livekit-server-sdk';
import { ProjecaoService } from './projecao.service';
import type { PrismaService } from '../prisma/prisma.service';

// Integração contra o Postgres real: o valor está no comportamento do banco
// (unicidade, upsert), que um mock não exercitaria.
const prisma = new PrismaClient();
const projecao = new ProjecaoService(prisma as unknown as PrismaService);

const SID = `RM_teste_${Date.now()}`;
const SALA = 'abc-defg-hij';

function evento(
  tipo: string,
  segundos: number,
  participante?: { identity: string; name: string; sid: string },
): WebhookEvent {
  return {
    id: `${tipo}-${segundos}-${participante?.sid ?? ''}`,
    event: tipo,
    createdAt: BigInt(segundos),
    room: { name: SALA, sid: SID },
    participant: participante
      ? { identity: participante.identity, name: participante.name, sid: participante.sid }
      : undefined,
  } as unknown as WebhookEvent;
}

const ana = { identity: 'u-ana', name: 'Ana', sid: 'PA_ana' };
const bruno = { identity: 'u-bruno', name: 'Bruno', sid: 'PA_bruno' };
const visitante = { identity: 'guest:abc-123', name: 'Visitante', sid: 'PA_visitante' };
const fiscal = { identity: 'observer:u-admin', name: 'Fiscal', sid: 'PA_fiscal' };

async function limpar(): Promise<void> {
  await prisma.meetingSession.deleteMany({ where: { roomSid: SID } });
}

beforeEach(limpar);
afterAll(async () => {
  await limpar();
  await prisma.$disconnect();
});

describe('ProjecaoService', () => {
  it('abre a sessão em room_started', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.roomName).toBe(SALA);
    expect(s?.endedAt).toBeNull();
  });

  it('registra a entrada e atualiza o pico', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    await projecao.aplicar(evento('participant_joined', 1020, bruno));

    const s = await prisma.meetingSession.findUnique({
      where: { roomSid: SID },
      include: { participations: true },
    });
    expect(s?.participations).toHaveLength(2);
    expect(s?.peakParticipants).toBe(2);
  });

  it('mantém o pico depois que alguém sai', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    await projecao.aplicar(evento('participant_joined', 1020, bruno));
    await projecao.aplicar(evento('participant_left', 1030, bruno));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(2);
  });

  it('conta o pico mesmo com as duas entradas processadas fora de ordem', async () => {
    // O caso que quebrava: cada entrada, sozinha, só enxerga quem já estava
    // gravado. Processadas ao contrário, nenhuma das duas via a outra.
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1020, bruno));
    await projecao.aplicar(evento('participant_joined', 1010, ana));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(2);
  });

  it('conta o pico pelo instante do evento, não pelo do processamento', async () => {
    // Cenário real: os dois estiveram juntos, mas a entrada do segundo chega
    // para processamento depois da saída do primeiro.
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    await projecao.aplicar(evento('participant_left', 1100, ana));
    await projecao.aplicar(evento('participant_joined', 1020, bruno));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(2);
  });

  it('não infla o pico com quem já tinha saído', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    await projecao.aplicar(evento('participant_left', 1020, ana));
    await projecao.aplicar(evento('participant_joined', 1030, bruno));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.peakParticipants).toBe(1);
  });

  it('fecha a participação com duração ao receber participant_left', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1000, ana));
    await projecao.aplicar(evento('participant_left', 1090, ana));

    const p = await prisma.participation.findFirst({ where: { identity: ana.identity } });
    expect(p?.durationSeconds).toBe(90);
    expect(p?.closedBy).toBe('OBSERVED');
  });

  it('marca convidado como GUEST e sem userId', async () => {
    // O nome é auto-declarado; o painel precisa poder dizer isso.
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, visitante));

    const p = await prisma.participation.findFirst({ where: { identity: visitante.identity } });
    expect(p?.origin).toBe('GUEST');
    expect(p?.userId).toBeNull();
  });

  it('marca usuário com conta como MEMBER e guarda o userId', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));

    const p = await prisma.participation.findFirst({ where: { identity: ana.identity } });
    expect(p?.origin).toBe('MEMBER');
    expect(p?.userId).toBe(ana.identity);
  });

  it('ignora o observador invisível: não vira participação nem conta no pico', async () => {
    // Se o hidden gerar webhook, o admin observador NÃO pode poluir a reunião:
    // ele não é participante, é auditoria.
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    await projecao.aplicar(evento('participant_joined', 1015, fiscal));

    const s = await prisma.meetingSession.findUnique({
      where: { roomSid: SID },
      include: { participations: true },
    });
    expect(s?.participations).toHaveLength(1);
    expect(s?.participations[0]?.identity).toBe(ana.identity);
    expect(s?.peakParticipants).toBe(1);
  });

  it('é idempotente: o mesmo participant_joined duas vezes não duplica', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    await projecao.aplicar(evento('participant_joined', 1010, ana));

    expect(await prisma.participation.count({ where: { identity: ana.identity } })).toBe(1);
  });

  it('cria a sessão mesmo se participant_joined chegar antes de room_started', async () => {
    // Webhook não garante ordem; sem isto a entrada seria perdida.
    await projecao.aplicar(evento('participant_joined', 1010, ana));
    const s = await prisma.meetingSession.findUnique({
      where: { roomSid: SID },
      include: { participations: true },
    });
    expect(s?.participations).toHaveLength(1);
  });

  it('ignora participant_left de quem nunca entrou', async () => {
    await projecao.aplicar(evento('room_started', 1000));
    await expect(projecao.aplicar(evento('participant_left', 1090, ana))).resolves.toBeUndefined();
    expect(await prisma.participation.count({ where: { identity: ana.identity } })).toBe(0);
  });

  it('fecha à força as participações abertas em room_finished', async () => {
    // Um participant_left perdido deixaria alguém "eternamente na sala".
    await projecao.aplicar(evento('room_started', 1000));
    await projecao.aplicar(evento('participant_joined', 1000, ana));
    await projecao.aplicar(evento('participant_joined', 1000, bruno));
    await projecao.aplicar(evento('participant_left', 1030, bruno));
    await projecao.aplicar(evento('room_finished', 1100));

    const s = await prisma.meetingSession.findUnique({ where: { roomSid: SID } });
    expect(s?.endedAt).toEqual(new Date(1100 * 1000));

    const daAna = await prisma.participation.findFirst({ where: { identity: ana.identity } });
    expect(daAna?.leftAt).toEqual(new Date(1100 * 1000));
    expect(daAna?.closedBy).toBe('RECONCILED');

    const doBruno = await prisma.participation.findFirst({ where: { identity: bruno.identity } });
    expect(doBruno?.closedBy).toBe('OBSERVED');
    expect(doBruno?.durationSeconds).toBe(30);
  });

  it('ignora eventos sem sala', async () => {
    const semSala = { id: 'x', event: 'room_started', createdAt: BigInt(1) } as unknown as WebhookEvent;
    await expect(projecao.aplicar(semSala)).resolves.toBeUndefined();
  });
});
