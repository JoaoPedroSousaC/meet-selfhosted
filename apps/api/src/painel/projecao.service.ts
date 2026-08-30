import { Injectable } from '@nestjs/common';
import type { WebhookEvent } from 'livekit-server-sdk';
import { ehConvidado } from '@meet/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProjecaoService {
  constructor(private readonly prisma: PrismaService) {}

  async aplicar(evento: WebhookEvent): Promise<void> {
    const roomSid = evento.room?.sid;
    const roomName = evento.room?.name;
    if (!roomSid || !roomName) return;

    const quando = new Date(Number(evento.createdAt) * 1000);

    switch (evento.event) {
      case 'room_started':
        await this.garantirSessao(roomSid, roomName, quando);
        return;
      case 'participant_joined':
        await this.registrarEntrada(evento, roomSid, roomName, quando);
        return;
      case 'participant_left':
        await this.registrarSaida(evento, roomSid, quando);
        return;
      case 'room_finished':
        await this.encerrarSessao(roomSid, quando);
        return;
      default:
        // Os demais eventos ficam só no log cru; não alimentam as projeções.
        return;
    }
  }

  /**
   * Cria a sessão se ainda não existe. Webhook não garante ordem: um
   * participant_joined pode chegar antes do room_started.
   */
  private async garantirSessao(roomSid: string, roomName: string, quando: Date): Promise<string> {
    const sessao = await this.prisma.meetingSession.upsert({
      where: { roomSid },
      create: { roomSid, roomName, startedAt: quando },
      update: {},
      select: { id: true },
    });
    return sessao.id;
  }

  private async registrarEntrada(
    evento: WebhookEvent,
    roomSid: string,
    roomName: string,
    quando: Date,
  ): Promise<void> {
    const participante = evento.participant;
    if (!participante?.sid) return;

    const meetingSessionId = await this.garantirSessao(roomSid, roomName, quando);
    const convidado = ehConvidado(participante.identity);

    await this.prisma.participation.upsert({
      where: {
        meetingSessionId_participantSid: { meetingSessionId, participantSid: participante.sid },
      },
      create: {
        meetingSessionId,
        participantSid: participante.sid,
        identity: participante.identity,
        name: participante.name || participante.identity,
        // Convidado tem nome auto-declarado e nenhuma conta: sem userId, e a
        // origem fica registrada para o painel não afirmar mais do que sabe.
        origin: convidado ? 'GUEST' : 'MEMBER',
        userId: convidado ? null : participante.identity,
        joinedAt: quando,
      },
      update: {},
    });

    // Conta quem estava presente NO INSTANTE do evento, não no momento em que
    // este webhook está sendo processado. Webhooks chegam com atraso e fora de
    // ordem: contar "quem está aberto agora" registraria pico 1 numa reunião de
    // duas pessoas se a entrada da segunda fosse processada depois da saída da
    // primeira.
    const presentes = await this.prisma.participation.count({
      where: {
        meetingSessionId,
        joinedAt: { lte: quando },
        OR: [{ leftAt: null }, { leftAt: { gt: quando } }],
      },
    });
    // O pico só cresce: GREATEST evita que uma saída posterior o reduza.
    await this.prisma.$executeRaw`
      UPDATE "MeetingSession"
      SET "peakParticipants" = GREATEST("peakParticipants", ${presentes})
      WHERE id = ${meetingSessionId}
    `;
  }

  private async registrarSaida(
    evento: WebhookEvent,
    roomSid: string,
    quando: Date,
  ): Promise<void> {
    const participante = evento.participant;
    if (!participante?.sid) return;

    const sessao = await this.prisma.meetingSession.findUnique({
      where: { roomSid },
      select: { id: true },
    });
    if (!sessao) return;

    const participacao = await this.prisma.participation.findUnique({
      where: {
        meetingSessionId_participantSid: {
          meetingSessionId: sessao.id,
          participantSid: participante.sid,
        },
      },
    });
    // Saída sem entrada correspondente: não há o que fechar.
    if (!participacao || participacao.leftAt) return;

    await this.prisma.participation.update({
      where: { id: participacao.id },
      data: {
        leftAt: quando,
        durationSeconds: segundosEntre(participacao.joinedAt, quando),
        closedBy: 'OBSERVED',
      },
    });
  }

  /**
   * Encerra a sessão e fecha à força quem ficou aberto: um participant_left
   * perdido deixaria a pessoa "eternamente na sala". O fechamento fica marcado
   * como RECONCILED para a auditoria saber que aquele horário foi inferido.
   */
  private async encerrarSessao(roomSid: string, quando: Date): Promise<void> {
    const sessao = await this.prisma.meetingSession.findUnique({
      where: { roomSid },
      select: { id: true },
    });
    if (!sessao) return;

    const abertas = await this.prisma.participation.findMany({
      where: { meetingSessionId: sessao.id, leftAt: null },
    });

    for (const p of abertas) {
      await this.prisma.participation.update({
        where: { id: p.id },
        data: {
          leftAt: quando,
          durationSeconds: segundosEntre(p.joinedAt, quando),
          closedBy: 'RECONCILED',
        },
      });
    }

    await this.prisma.meetingSession.update({
      where: { id: sessao.id },
      data: { endedAt: quando },
    });
  }
}

function segundosEntre(inicio: Date, fim: Date): number {
  return Math.max(0, Math.round((fim.getTime() - inicio.getTime()) / 1000));
}
