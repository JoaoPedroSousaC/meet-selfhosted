import { Injectable } from '@nestjs/common';
import type { WebhookEvent } from 'livekit-server-sdk';
import { isGuest, isObserver } from '@meet/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProjectionService {
  constructor(private readonly prisma: PrismaService) {}

  async apply(event: WebhookEvent): Promise<void> {
    const roomSid = event.room?.sid;
    const roomName = event.room?.name;
    if (!roomSid || !roomName) return;

    // O observador invisível não é participante: se o hidden gerar webhook, o
    // evento dele não alimenta as projeções. Sua auditoria é o RoomEvent
    // observer_watch, registrado quando o token é emitido.
    if (event.participant && isObserver(event.participant.identity)) return;

    const at = new Date(Number(event.createdAt) * 1000);

    switch (event.event) {
      case 'room_started':
        await this.ensureSession(roomSid, roomName, at);
        return;
      case 'participant_joined':
        await this.recordJoin(event, roomSid, roomName, at);
        return;
      case 'participant_left':
        await this.recordLeave(event, roomSid, at);
        return;
      case 'room_finished':
        await this.endSession(roomSid, at);
        return;
      default:
        return;
    }
  }

  /**
   * Cria a sessão se ainda não existe. Webhook não garante ordem: um
   * participant_joined pode chegar antes do room_started.
   */
  private async ensureSession(roomSid: string, roomName: string, at: Date): Promise<string> {
    const session = await this.prisma.meetingSession.upsert({
      where: { roomSid },
      create: { roomSid, roomName, startedAt: at },
      update: {},
      select: { id: true },
    });
    return session.id;
  }

  private async recordJoin(
    event: WebhookEvent,
    roomSid: string,
    roomName: string,
    at: Date,
  ): Promise<void> {
    const participant = event.participant;
    if (!participant?.sid) return;

    const meetingSessionId = await this.ensureSession(roomSid, roomName, at);
    const guest = isGuest(participant.identity);

    await this.prisma.participation.upsert({
      where: {
        meetingSessionId_participantSid: { meetingSessionId, participantSid: participant.sid },
      },
      create: {
        meetingSessionId,
        participantSid: participant.sid,
        identity: participant.identity,
        name: participant.name || participant.identity,
        // Convidado tem nome auto-declarado e nenhuma conta: sem userId, e a
        // origem fica registrada para o painel não afirmar mais do que sabe.
        origin: guest ? 'GUEST' : 'MEMBER',
        userId: guest ? null : participant.identity,
        joinedAt: at,
      },
      update: {},
    });

    await this.recalculatePeak(meetingSessionId);
  }

  private async recordLeave(event: WebhookEvent, roomSid: string, at: Date): Promise<void> {
    const participant = event.participant;
    if (!participant?.sid) return;

    const session = await this.prisma.meetingSession.findUnique({
      where: { roomSid },
      select: { id: true },
    });
    if (!session) return;

    const participation = await this.prisma.participation.findUnique({
      where: {
        meetingSessionId_participantSid: {
          meetingSessionId: session.id,
          participantSid: participant.sid,
        },
      },
    });
    if (!participation || participation.leftAt) return;

    await this.prisma.participation.update({
      where: { id: participation.id },
      data: {
        leftAt: at,
        durationSeconds: secondsBetween(participation.joinedAt, at),
        closedBy: 'OBSERVED',
      },
    });

    // Saber a hora da saída pode reduzir uma sobreposição que antes parecia
    // existir, então o pico é recalculado também aqui.
    await this.recalculatePeak(session.id);
  }

  /**
   * Recalcula o pico a partir de zero, como função das participações.
   *
   * Contar incrementalmente não funciona: webhooks chegam fora de ordem, e se
   * as duas entradas de uma reunião de duas pessoas forem processadas em ordem
   * trocada, cada uma enxerga apenas a si mesma e o pico fica 1. Aqui o número
   * é derivado do dado completo — em cada instante de entrada, quantas pessoas
   * estavam presentes — e o maior valor vence. Independe de ordem de chegada.
   */
  private async recalculatePeak(meetingSessionId: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "MeetingSession" ms
      SET "peakParticipants" = COALESCE((
        SELECT MAX(c) FROM (
          SELECT count(*) AS c
          FROM "Participation" p1
          JOIN "Participation" p2
            ON p2."meetingSessionId" = p1."meetingSessionId"
           AND p2."joinedAt" <= p1."joinedAt"
           AND (p2."leftAt" IS NULL OR p2."leftAt" > p1."joinedAt")
          WHERE p1."meetingSessionId" = ms.id
          GROUP BY p1.id
        ) t
      ), 0)
      WHERE ms.id = ${meetingSessionId}
    `;
  }

  /**
   * Encerra a sessão e fecha à força quem ficou aberto: um participant_left
   * perdido deixaria a pessoa "eternamente na sala". O fechamento fica marcado
   * como RECONCILED para a auditoria saber que aquele horário foi inferido.
   */
  private async endSession(roomSid: string, at: Date): Promise<void> {
    const session = await this.prisma.meetingSession.findUnique({
      where: { roomSid },
      select: { id: true },
    });
    if (!session) return;

    const open = await this.prisma.participation.findMany({
      where: { meetingSessionId: session.id, leftAt: null },
    });

    for (const p of open) {
      await this.prisma.participation.update({
        where: { id: p.id },
        data: {
          leftAt: at,
          durationSeconds: secondsBetween(p.joinedAt, at),
          closedBy: 'RECONCILED',
        },
      });
    }

    await this.prisma.meetingSession.update({
      where: { id: session.id },
      data: { endedAt: at },
    });

    await this.recalculatePeak(session.id);
  }
}

function secondsBetween(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));
}
