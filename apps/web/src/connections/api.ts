import type { ConnectionStatus, TelemetrySample, TelemetryValue } from '@meet/shared';
import { get } from '../dashboard/api';

export type SampleView = Omit<TelemetrySample, 'id'>;

export type DeviceSummary = {
  microphone: string | null;
  camera: string | null;
  speaker: string | null;
};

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
  sample: SampleView | null;
};

export type LiveConnectionRoom = {
  name: string;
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
