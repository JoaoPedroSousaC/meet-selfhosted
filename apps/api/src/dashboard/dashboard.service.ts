import { Injectable } from '@nestjs/common';
import { TrackSource, type ParticipantInfo } from '@livekit/protocol';
import { isGuest, isObserver } from '@meet/shared';
import { LivekitService } from '../livekit/livekit.service';
import { PrismaService } from '../prisma/prisma.service';

export type LivePerson = {
  identity: string;
  name: string;
  /** Nome auto-declarado: entrou por link, sem autenticar. */
  isGuest: boolean;
  camera: boolean;
  microphone: boolean;
  screen: boolean;
};

export type LiveRoom = {
  name: string;
  sid: string;
  participants: number;
  /** Admins observando em silêncio — contados, mas fora da lista de pessoas. */
  observers: number;
  since: string;
  people: LivePerson[];
};

export type HistoryMeeting = {
  id: string;
  room: string;
  /** Id da reunião no SFU: liga o histórico ao detalhe de conexão de cada pessoa. */
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  peakParticipants: number;
  participations: Array<{
    identity: string;
    name: string;
    isGuest: boolean;
    joinedAt: string;
    leftAt: string | null;
    durationMinutes: number | null;
    closedBy: string | null;
  }>;
};

function isTrackActive(participant: ParticipantInfo, source: TrackSource): boolean {
  return participant.tracks.some((t) => t.source === source && !t.muted);
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly livekit: LivekitService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Estado ao vivo, direto da API do SFU: sempre correto, sem memória.
   * Lê apenas metadados — nenhuma track é assinada, custo de banda zero.
   */
  async activeRooms(): Promise<LiveRoom[]> {
    const rooms = await this.livekit.listRooms();

    return Promise.all(
      rooms.map(async (room) => {
        const all = await this.livekit.listParticipants(room.name);
        // Observadores invisíveis saem da contagem e da lista: eles não são
        // participantes da reunião, e a contagem tem que bater com o que os
        // próprios participantes veem.
        const observers = all.filter((p) => isObserver(p.identity)).length;
        const people = all.filter((p) => !isObserver(p.identity));
        return {
          name: room.name,
          sid: room.sid,
          participants: people.length,
          observers,
          since: new Date(Number(room.creationTime) * 1000).toISOString(),
          people: people.map((p) => ({
            identity: p.identity,
            name: p.name || p.identity,
            isGuest: isGuest(p.identity),
            camera: isTrackActive(p, TrackSource.CAMERA),
            microphone: isTrackActive(p, TrackSource.MICROPHONE),
            screen: isTrackActive(p, TrackSource.SCREEN_SHARE),
          })),
        };
      }),
    );
  }

  /** Histórico permanente, vindo das projeções do log. */
  async history(limit = 50): Promise<HistoryMeeting[]> {
    const sessions = await this.prisma.meetingSession.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: { participations: { orderBy: { joinedAt: 'asc' } } },
    });

    return sessions.map((s) => ({
      id: s.id,
      room: s.roomName,
      roomSid: s.roomSid,
      startedAt: s.startedAt.toISOString(),
      endedAt: s.endedAt?.toISOString() ?? null,
      durationMinutes: s.endedAt
        ? Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 60000)
        : null,
      peakParticipants: s.peakParticipants,
      participations: s.participations.map((p) => ({
        identity: p.identity,
        name: p.name,
        isGuest: p.origin === 'GUEST',
        joinedAt: p.joinedAt.toISOString(),
        leftAt: p.leftAt?.toISOString() ?? null,
        durationMinutes: p.durationSeconds === null ? null : Math.round(p.durationSeconds / 60),
        closedBy: p.closedBy,
      })),
    }));
  }
}
