import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { buildLanes, detectIncidents, type Interval } from './meeting-timeline';

export type IntervalView = { from: string; to: string };

export type MeetingLaneView = {
  identity: string;
  name: string;
  isGuest: boolean;
  presence: IntervalView[];
  drops: IntervalView[];
  unstable: IntervalView[];
};

export type IncidentView = {
  kind: 'coletiva' | 'individual';
  from: string;
  to: string;
  people: Array<{ identity: string; name: string }>;
  present: number;
};

export type MeetingView = {
  roomName: string;
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
  /** A reunião está em andamento: a tela continua atualizando. */
  live: boolean;
  lanes: MeetingLaneView[];
  incidents: IncidentView[];
};

/** Só o que desenha a linha do tempo da reunião; troca de aparelho fica no detalhe. */
const TIMELINE_TYPES = [
  'reconnecting',
  'reconnected',
  'network_offline',
  'network_online',
  'quality_changed',
  'disconnected',
  'client_info',
];

function toView(intervals: Interval[]): IntervalView[] {
  return intervals.map((i) => ({ from: i.from.toISOString(), to: i.to.toISOString() }));
}

@Injectable()
export class MeetingService {
  constructor(private readonly prisma: PrismaService) {}

  /** A reunião inteira: todas as pessoas no mesmo eixo de tempo, e as quedas coletivas. */
  async meeting(roomSid: string, now = new Date()): Promise<MeetingView> {
    const [session, events] = await Promise.all([
      this.prisma.meetingSession.findUnique({
        where: { roomSid },
        include: { participations: true },
      }),
      this.prisma.participantEvent.findMany({
        where: { roomSid, type: { in: TIMELINE_TYPES } },
        orderBy: { occurredAt: 'asc' },
      }),
    ]);

    const first = events[0];
    if (!session && !first) {
      throw new NotFoundException('Nenhum registro desta reunião');
    }

    const end = session?.endedAt ?? now;
    const lanes = buildLanes(
      (session?.participations ?? []).map((p) => ({
        identity: p.identity,
        name: p.name,
        joinedAt: p.joinedAt,
        leftAt: p.leftAt,
      })),
      events.map((e) => ({
        identity: e.identity,
        name: e.name,
        type: e.type,
        data: e.data,
        occurredAt: e.occurredAt,
      })),
      end,
    );
    const names = new Map(lanes.map((l) => [l.identity, l.name]));

    return {
      roomName: session?.roomName ?? first?.roomName ?? '',
      roomSid,
      startedAt: (session?.startedAt ?? first?.occurredAt ?? now).toISOString(),
      endedAt: session?.endedAt?.toISOString() ?? null,
      live: session ? session.endedAt === null : true,
      lanes: lanes.map((lane) => ({
        identity: lane.identity,
        name: lane.name,
        isGuest: lane.isGuest,
        presence: toView(lane.presence),
        drops: toView(lane.drops),
        unstable: toView(lane.unstable),
      })),
      incidents: detectIncidents(lanes).map((incident) => ({
        kind: incident.kind,
        from: incident.from.toISOString(),
        to: incident.to.toISOString(),
        people: incident.identities.map((identity) => ({
          identity,
          name: names.get(identity) ?? identity,
        })),
        present: incident.present,
      })),
    };
  }
}
