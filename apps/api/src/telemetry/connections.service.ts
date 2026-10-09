import { Injectable, NotFoundException } from '@nestjs/common';
import type { ParticipantSample } from '@prisma/client';
import {
  TELEMETRY_SAMPLE_INTERVAL_MS,
  isGuest,
  isObserver,
  type ConnectionStatus,
  type TelemetryLimitation,
  type TelemetryQuality,
  type TelemetrySample,
  type TelemetryValue,
} from '@meet/shared';
import { LivekitService } from '../livekit/livekit.service';
import { PrismaService } from '../prisma/prisma.service';
import { deriveStatus } from './connection-status';
import {
  eventFields,
  summarizeEvents,
  type DeviceSummary,
  type NetworkSummary,
} from './event-summary';
import { RetentionService } from './retention.service';

export type SampleView = Omit<TelemetrySample, 'id'>;

export type LiveConnection = {
  identity: string;
  name: string;
  /** Nome auto-declarado: entrou por link, sem autenticar. */
  isGuest: boolean;
  status: ConnectionStatus;
  lastReportAt: string | null;
  drops: number;
  devices: DeviceSummary;
  path: string | null;
  client: Record<string, TelemetryValue> | null;
  networkChanges: number;
  /** Tipo e velocidade da rede segundo o navegador; nulo quando ele não informa. */
  network: NetworkSummary | null;
  sample: SampleView | null;
  /** O RTT das leituras recentes, da mais antiga para a mais nova: o traço da tela ao vivo. */
  recentRtt: Array<number | null>;
};

export type LiveConnectionRoom = {
  /** O código da sala, que é o nome dela no LiveKit. */
  name: string;
  /** O nome que deram à sala ao criá-la; nulo para sala criada direto no SFU. */
  title: string | null;
  sid: string;
  since: string;
  people: LiveConnection[];
};

export type TimelineEvent = {
  id: string;
  type: string;
  at: string;
  data: Record<string, TelemetryValue>;
};

export type ConnectionDetail = {
  roomName: string;
  roomSid: string;
  identity: string;
  name: string;
  isGuest: boolean;
  joinedAt: string | null;
  leftAt: string | null;
  /** A pessoa ainda está na reunião: a tela continua atualizando. */
  live: boolean;
  drops: number;
  devices: DeviceSummary;
  path: string | null;
  client: Record<string, TelemetryValue> | null;
  /** A rede pública mais recente, mascarada: o IP inteiro nunca é guardado. */
  publicNetwork: string | null;
  networkChanges: number;
  events: TimelineEvent[];
  samples: SampleView[];
  /** Não há amostras porque a retenção já as apagou — não porque faltou coleta. */
  samplesExpired: boolean;
};

/** Sem presença registrada ainda, um reporte no último minuto conta como "na reunião". */
const RECENT_MS = 60_000;

/** Leituras que o traço de latência cobre: uns 2 minutos. */
const RECENT_SAMPLES = Math.round(120_000 / TELEMETRY_SAMPLE_INTERVAL_MS);

function latest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

function toSampleView(row: ParticipantSample): SampleView {
  return {
    at: row.at.toISOString(),
    quality: row.quality as TelemetryQuality | null,
    rttMs: row.rttMs,
    availableOutKbps: row.availableOutKbps,
    sendKbps: row.sendKbps,
    recvKbps: row.recvKbps,
    upLossPct: row.upLossPct,
    downLossPct: row.downLossPct,
    jitterMs: row.jitterMs,
    micLevel: row.micLevel,
    audioConcealedPct: row.audioConcealedPct,
    camWidth: row.camWidth,
    camHeight: row.camHeight,
    camFps: row.camFps,
    limitation: row.limitation as TelemetryLimitation | null,
    screenWidth: row.screenWidth,
    screenHeight: row.screenHeight,
    screenFps: row.screenFps,
    freezeCount: row.freezeCount,
    freezeMs: row.freezeMs,
  };
}

@Injectable()
export class ConnectionsService {
  constructor(
    private readonly livekit: LivekitService,
    private readonly prisma: PrismaService,
    private readonly retention: RetentionService,
  ) {}

  /**
   * Quem está em cada sala agora (verdade do SFU) com a última telemetria de
   * cada pessoa (verdade do navegador dela). As duas fontes se cobrem: quem
   * está na sala mas parou de reportar é justamente quem caiu.
   */
  async live(now = new Date()): Promise<LiveConnectionRoom[]> {
    const rooms = await this.livekit.listRooms();
    // Uma consulta para todas as salas: o código é o slug do cadastro.
    const titles = new Map(
      rooms.length === 0
        ? []
        : (
            await this.prisma.room.findMany({
              where: { slug: { in: rooms.map((room) => room.name) } },
              select: { slug: true, name: true },
            })
          ).map((room) => [room.slug, room.name]),
    );

    return Promise.all(
      rooms.map(async (room) => {
        const [participants, events] = await Promise.all([
          this.livekit.listParticipants(room.name),
          this.prisma.participantEvent.findMany({
            where: { roomSid: room.sid },
            orderBy: { occurredAt: 'asc' },
          }),
        ]);

        const people = await Promise.all(
          participants
            .filter((p) => !isObserver(p.identity))
            .map(async (p): Promise<LiveConnection> => {
              // Da mais nova para a mais antiga: a primeira é a leitura da linha,
              // as outras só alimentam o traço.
              const recent = await this.prisma.participantSample.findMany({
                where: { roomSid: room.sid, identity: p.identity },
                orderBy: { at: 'desc' },
                take: RECENT_SAMPLES,
              });
              const sample = recent[0];
              const summary = summarizeEvents(events.filter((e) => e.identity === p.identity));
              const lastReportAt = latest(sample?.at ?? null, summary.lastReceivedAt);

              return {
                identity: p.identity,
                name: p.name || p.identity,
                isGuest: isGuest(p.identity),
                status: deriveStatus({
                  lastReportAt,
                  lastConnectivity: summary.lastConnectivity,
                  quality: sample?.quality ?? summary.lastQuality,
                  hidden: summary.hidden,
                  now,
                }),
                lastReportAt: lastReportAt?.toISOString() ?? null,
                drops: summary.drops,
                devices: summary.devices,
                path: summary.path,
                client: summary.client,
                networkChanges: summary.networkChanges,
                network: summary.network,
                sample: sample ? toSampleView(sample) : null,
                recentRtt: recent.map((row) => row.rttMs).reverse(),
              };
            }),
        );

        return {
          name: room.name,
          title: titles.get(room.name) ?? null,
          sid: room.sid,
          since: new Date(Number(room.creationTime) * 1000).toISOString(),
          people,
        };
      }),
    );
  }

  /** Tudo o que se sabe de uma pessoa numa reunião — em andamento ou passada. */
  async detail(roomSid: string, identity: string, now = new Date()): Promise<ConnectionDetail> {
    const [events, samples, participations] = await Promise.all([
      this.prisma.participantEvent.findMany({
        where: { roomSid, identity },
        orderBy: { occurredAt: 'asc' },
      }),
      this.prisma.participantSample.findMany({
        where: { roomSid, identity },
        orderBy: { at: 'asc' },
      }),
      // Mais de uma quando a pessoa saiu e voltou: a linha do tempo é da pessoa
      // na reunião, não de cada conexão.
      this.prisma.participation.findMany({
        where: { identity, meetingSession: { roomSid } },
        orderBy: { joinedAt: 'asc' },
        include: { meetingSession: { select: { roomName: true } } },
      }),
    ]);

    if (events.length === 0 && samples.length === 0 && participations.length === 0) {
      throw new NotFoundException('Nenhum registro desta pessoa nesta reunião');
    }

    const first = participations[0];
    const last = participations.at(-1);
    const summary = summarizeEvents(events);
    const joinedAt = first?.joinedAt ?? events[0]?.occurredAt ?? samples[0]?.at ?? null;
    const lastReportAt = latest(samples.at(-1)?.at ?? null, summary.lastReceivedAt);

    return {
      roomName: first?.meetingSession.roomName ?? events[0]?.roomName ?? samples[0]?.roomName ?? '',
      roomSid,
      identity,
      name: first?.name ?? events[0]?.name ?? identity,
      isGuest: isGuest(identity),
      joinedAt: joinedAt?.toISOString() ?? null,
      leftAt: last?.leftAt?.toISOString() ?? null,
      live: last
        ? last.leftAt === null
        : lastReportAt !== null && now.getTime() - lastReportAt.getTime() < RECENT_MS,
      drops: summary.drops,
      devices: summary.devices,
      path: summary.path,
      client: summary.client,
      publicNetwork: summary.publicNetwork,
      networkChanges: summary.networkChanges,
      events: events.map((e) => ({
        id: e.id,
        type: e.type,
        at: e.occurredAt.toISOString(),
        data: eventFields(e.data),
      })),
      samples: samples.map(toSampleView),
      // Eventos são permanentes: se houve coleta, há ao menos o client_info.
      // Sem nenhum, a pessoa nunca reportou (reunião anterior à telemetria,
      // cliente antigo) — não houve leitura para a retenção apagar.
      samplesExpired:
        samples.length === 0 &&
        events.length > 0 &&
        joinedAt !== null &&
        joinedAt < this.retention.cutoff(now),
    };
  }
}
