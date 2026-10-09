import { Injectable } from '@nestjs/common';
import { TrackSource, type ParticipantInfo } from '@livekit/protocol';
import { isGuest, isObserver } from '@meet/shared';
import { LivekitService } from '../livekit/livekit.service';
import { PrismaService } from '../prisma/prisma.service';
import { HEALTH_EVENT_TYPES, meetingHealth, type HealthEvent } from './meeting-health';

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
  /** O nome que deram à sala ao criá-la; `name` é o código. Null sem cadastro. */
  title: string | null;
  sid: string;
  participants: number;
  /** Admins observando em silêncio — contados, mas fora da lista de pessoas. */
  observers: number;
  since: string;
  people: LivePerson[];
};

export type HistoryMeeting = {
  id: string;
  /** O código da sala (o nome dela no SFU). */
  room: string;
  /** O nome que deram à sala ao criá-la. Null sem cadastro. */
  title: string | null;
  /** Id da reunião no SFU: liga o histórico ao detalhe de conexão de cada pessoa. */
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  peakParticipants: number;
  /** Quantas vezes alguém caiu (eventos reconnecting). */
  drops: number;
  /** Quantas dessas foram de muita gente junto, pela regra da tela da reunião. */
  collectiveDrops: number;
  participations: Array<{
    identity: string;
    name: string;
    isGuest: boolean;
    joinedAt: string;
    leftAt: string | null;
    durationMinutes: number | null;
    closedBy: string | null;
    drops: number;
    /** Do client_info da pessoa naquela reunião; null quando não chegou. */
    mobile: boolean | null;
  }>;
};

export type HistoryQuery = {
  /** Só reuniões que começaram antes deste instante: a próxima página. */
  before?: Date;
  limit?: number;
  /** O fim das reuniões que ainda não acabaram. */
  now?: Date;
};

export const HISTORY_PAGE_SIZE = 50;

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
    const titles = await this.titles(rooms.map((room) => room.name));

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
          title: titles.get(room.name) ?? null,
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

  /** O nome dado a cada sala, pelo código. Salas arquivadas também: o histórico é delas. */
  private async titles(slugs: string[]): Promise<Map<string, string>> {
    if (slugs.length === 0) return new Map();
    const rooms = await this.prisma.room.findMany({
      where: { slug: { in: [...new Set(slugs)] } },
      select: { slug: true, name: true },
    });
    return new Map(rooms.map((room) => [room.slug, room.name]));
  }

  /** Histórico permanente, vindo das projeções do log. */
  async history({
    before,
    limit = HISTORY_PAGE_SIZE,
    now = new Date(),
  }: HistoryQuery = {}): Promise<HistoryMeeting[]> {
    const sessions = await this.prisma.meetingSession.findMany({
      where: before ? { startedAt: { lt: before } } : undefined,
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: { participations: { orderBy: { joinedAt: 'asc' } } },
    });
    if (sessions.length === 0) return [];

    // Os eventos da página inteira de uma vez: uma consulta por reunião seriam
    // cinquenta idas ao banco a cada atualização do painel.
    const [events, titles] = await Promise.all([
      this.prisma.participantEvent.findMany({
        where: {
          roomSid: { in: sessions.map((s) => s.roomSid) },
          type: { in: HEALTH_EVENT_TYPES },
        },
        orderBy: { occurredAt: 'asc' },
        select: {
          roomSid: true,
          identity: true,
          name: true,
          type: true,
          data: true,
          occurredAt: true,
        },
      }),
      this.titles(sessions.map((s) => s.roomName)),
    ]);
    const eventsBySid = new Map<string, HealthEvent[]>();
    for (const { roomSid, ...event } of events) {
      const list = eventsBySid.get(roomSid) ?? [];
      list.push(event);
      eventsBySid.set(roomSid, list);
    }

    return sessions.map((s) => {
      const health = meetingHealth(
        s.participations,
        eventsBySid.get(s.roomSid) ?? [],
        s.endedAt ?? now,
      );
      return {
        id: s.id,
        room: s.roomName,
        title: titles.get(s.roomName) ?? null,
        roomSid: s.roomSid,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt?.toISOString() ?? null,
        durationMinutes: s.endedAt
          ? Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 60000)
          : null,
        peakParticipants: s.peakParticipants,
        drops: health.drops,
        collectiveDrops: health.collectiveDrops,
        participations: s.participations.map((p, i) => ({
          identity: p.identity,
          name: p.name,
          isGuest: p.origin === 'GUEST',
          joinedAt: p.joinedAt.toISOString(),
          leftAt: p.leftAt?.toISOString() ?? null,
          durationMinutes: p.durationSeconds === null ? null : Math.round(p.durationSeconds / 60),
          closedBy: p.closedBy,
          drops: health.participations[i]?.drops ?? 0,
          mobile: health.participations[i]?.mobile ?? null,
        })),
      };
    });
  }
}
