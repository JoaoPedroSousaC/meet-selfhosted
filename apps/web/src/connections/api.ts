import type { ConnectionStatus, TelemetrySample, TelemetryValue } from '@meet/shared';
import { get } from '../dashboard/api';

export type SampleView = Omit<TelemetrySample, 'id'>;

export type DeviceSummary = {
  microphone: string | null;
  camera: string | null;
  speaker: string | null;
};

/** `type` vem do navigator.connection (`wifi`, `cellular`…); `speed`, do effectiveType (`4g`). */
export type NetworkView = { type: string | null; speed: string | null };

export type LiveConnection = {
  identity: string;
  name: string;
  isGuest: boolean;
  status: ConnectionStatus;
  lastReportAt: string | null;
  drops: number;
  devices: DeviceSummary;
  path: string | null;
  client: Record<string, TelemetryValue> | null;
  networkChanges: number;
  /** Tipo e velocidade da rede segundo o navegador; nulo quando ele não informa. */
  network: NetworkView | null;
  sample: SampleView | null;
  /** O RTT das leituras dos últimos ~2 min, da mais antiga para a mais nova. */
  recentRtt: Array<number | null>;
};

export type LiveConnectionRoom = {
  /** O código da sala, que é o nome dela no LiveKit. */
  name: string;
  /** O nome que deram à sala ao criá-la; nulo para sala sem cadastro. */
  title?: string | null;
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
  live: boolean;
  drops: number;
  devices: DeviceSummary;
  path: string | null;
  client: Record<string, TelemetryValue> | null;
  /** Mascarada pela API (`187.45.1.x`): o IP inteiro nunca é guardado. */
  publicNetwork: string | null;
  networkChanges: number;
  events: TimelineEvent[];
  samples: SampleView[];
  samplesExpired: boolean;
};

export type IntervalView = { from: string; to: string };

export type MeetingLane = {
  identity: string;
  name: string;
  isGuest: boolean;
  presence: IntervalView[];
  drops: IntervalView[];
  unstable: IntervalView[];
};

export type MeetingIncident = {
  kind: 'coletiva' | 'individual';
  from: string;
  to: string;
  people: Array<{ identity: string; name: string }>;
  present: number;
};

export type MeetingTimeline = {
  roomName: string;
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
  live: boolean;
  lanes: MeetingLane[];
  incidents: MeetingIncident[];
};

export function fetchLiveConnections(): Promise<LiveConnectionRoom[]> {
  return get<LiveConnectionRoom[]>('/api/admin/connections');
}

// encodeURIComponent nos dois: a identity de convidado é `guest:…`, e um
// dois-pontos cru no caminho não é confiável em todo proxy.
export function fetchConnectionDetail(roomSid: string, identity: string): Promise<ConnectionDetail> {
  return get<ConnectionDetail>(
    `/api/admin/connections/${encodeURIComponent(roomSid)}/${encodeURIComponent(identity)}`,
  );
}

/** A rota da tela de detalhe no web. */
export function detailPath(roomSid: string, identity: string): string {
  return `/connections/${encodeURIComponent(roomSid)}/${encodeURIComponent(identity)}`;
}

export function fetchMeeting(roomSid: string): Promise<MeetingTimeline> {
  return get<MeetingTimeline>(`/api/admin/connections/${encodeURIComponent(roomSid)}`);
}

/** A rota da visão da reunião inteira no web. */
export function meetingPath(roomSid: string): string {
  return `/meetings/${encodeURIComponent(roomSid)}`;
}

export type JoinFailureView = {
  id: string;
  at: string;
  roomName: string;
  identity: string;
  name: string;
  isGuest: boolean;
  /** O reasonName do LiveKit (ServerUnreachable, Timeout…) ou o nome do erro. */
  reason: string;
  message: string | null;
  elapsedMs: number | null;
  online: boolean | null;
  network: string | null;
  client: Record<string, TelemetryValue> | null;
};

/** Quem tentou entrar nas últimas 24 h e não conectou ao servidor de vídeo. */
export function fetchJoinFailures(): Promise<JoinFailureView[]> {
  return get<JoinFailureView[]>('/api/admin/connections/join-failures');
}
