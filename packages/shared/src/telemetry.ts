/**
 * Contrato da telemetria de conexão: o que o navegador de cada participante
 * reporta e o que a API aceita. Vive aqui para os dois lados não divergirem em
 * silêncio — um tipo de evento que só um deles conhecesse seria recusado ou
 * ignorado sem erro nenhum à vista.
 */

export const TELEMETRY_EVENT_TYPES = [
  'client_info',
  'quality_changed',
  'reconnecting',
  'reconnected',
  'disconnected',
  'network_offline',
  'network_online',
  'device_changed',
  'device_lost',
  'media_error',
  'track_toggled',
  'path_changed',
  'network_changed',
] as const;
export type TelemetryEventType = (typeof TELEMETRY_EVENT_TYPES)[number];

/** Os mesmos valores do `ConnectionQuality` do livekit-client. */
export const TELEMETRY_QUALITIES = ['excellent', 'good', 'poor', 'lost', 'unknown'] as const;
export type TelemetryQuality = (typeof TELEMETRY_QUALITIES)[number];

/** Os valores de `qualityLimitationReason` das estatísticas do WebRTC. */
export const TELEMETRY_LIMITATIONS = ['none', 'cpu', 'bandwidth', 'other'] as const;
export type TelemetryLimitation = (typeof TELEMETRY_LIMITATIONS)[number];

/** Por onde a mídia está passando até o SFU. */
export const TELEMETRY_PATHS = ['udp', 'tcp', 'relay'] as const;
export type TelemetryPath = (typeof TELEMETRY_PATHS)[number];

export const TELEMETRY_DEVICE_KINDS = ['microphone', 'camera', 'speaker'] as const;
export type TelemetryDeviceKind = (typeof TELEMETRY_DEVICE_KINDS)[number];

export const CONNECTION_STATUSES = ['boa', 'instavel', 'caiu', 'sem-telemetria'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export const TELEMETRY_MAX_EVENTS_PER_BATCH = 50;
export const TELEMETRY_MAX_SAMPLES_PER_BATCH = 30;
export const TELEMETRY_MAX_TEXT = 200;
export const TELEMETRY_SAMPLE_INTERVAL_MS = 10_000;

export type TelemetryValue = string | number | boolean | null;

export type TelemetryEvent = {
  /** Gerado no navegador: é o que deixa o reenvio de um lote inofensivo. */
  id: string;
  type: TelemetryEventType;
  /** Relógio do navegador, ISO 8601. A API corrige o desvio. */
  at: string;
  data: Record<string, TelemetryValue>;
};

/** Uma leitura a cada 10 s. Nulo = o navegador não informou. */
export type TelemetrySample = {
  id: string;
  at: string;
  quality: TelemetryQuality | null;
  rttMs: number | null;
  availableOutKbps: number | null;
  sendKbps: number | null;
  recvKbps: number | null;
  upLossPct: number | null;
  downLossPct: number | null;
  jitterMs: number | null;
  micLevel: number | null;
  audioConcealedPct: number | null;
  camWidth: number | null;
  camHeight: number | null;
  camFps: number | null;
  limitation: TelemetryLimitation | null;
  screenWidth: number | null;
  screenHeight: number | null;
  screenFps: number | null;
  freezeCount: number | null;
  freezeMs: number | null;
};

export type TelemetryBatch = {
  /** Relógio do navegador no instante do envio: a referência para o desvio. */
  sentAt: string;
  roomSid: string;
  participantSid: string;
  events: TelemetryEvent[];
  samples: TelemetrySample[];
};

export function emptySample(id: string, at: string): TelemetrySample {
  return {
    id,
    at,
    quality: null,
    rttMs: null,
    availableOutKbps: null,
    sendKbps: null,
    recvKbps: null,
    upLossPct: null,
    downLossPct: null,
    jitterMs: null,
    micLevel: null,
    audioConcealedPct: null,
    camWidth: null,
    camHeight: null,
    camFps: null,
    limitation: null,
    screenWidth: null,
    screenHeight: null,
    screenFps: null,
    freezeCount: null,
    freezeMs: null,
  };
}
