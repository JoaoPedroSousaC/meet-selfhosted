import {
  TELEMETRY_LIMITATIONS,
  emptySample,
  type TelemetryLimitation,
  type TelemetryPath,
  type TelemetryQuality,
  type TelemetrySample,
} from '@meet/shared';

/** Uma entrada de `RTCPeerConnection.getStats()`, do jeito que o navegador entrega. */
export type StatEntry = { id: string; type: string; [key: string]: unknown };

export type LocalSource = 'microphone' | 'camera' | 'screen' | 'other';

/** Uma leitura das estatísticas de todas as faixas, num instante. */
export type Snapshot = {
  at: number;
  local: Array<{ source: LocalSource; stats: StatEntry[] }>;
  remote: Array<{ kind: 'audio' | 'video'; stats: StatEntry[] }>;
};

type Side = 'local' | 'remote';

/** Número finito ou nulo — nunca NaN, nunca undefined. */
function num(entry: StatEntry | undefined, key: string): number | null {
  const value = entry?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function ofType(stats: StatEntry[], type: string): StatEntry[] {
  return stats.filter((s) => s.type === type);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function largest(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length > 0 ? Math.max(...present) : null;
}

/**
 * O par de candidatos em uso. O transporte aponta para ele; navegador que não
 * reporta o transporte cai no par nomeado e bem-sucedido.
 */
function activePair(stats: StatEntry[]): StatEntry | undefined {
  const pairs = ofType(stats, 'candidate-pair');
  const selected = ofType(stats, 'transport')
    .map((t) => t['selectedCandidatePairId'])
    .find((id) => typeof id === 'string');
  return (
    pairs.find((p) => p.id === selected) ??
    pairs.find((p) => p['nominated'] === true && p['state'] === 'succeeded')
  );
}

function indexById(snapshot: Snapshot | null): Map<string, StatEntry> {
  const map = new Map<string, StatEntry>();
  if (!snapshot) return map;
  // O lado entra na chave: envio e recebimento são conexões diferentes, e o id
  // de uma entrada só é único dentro da sua.
  for (const track of snapshot.local) for (const s of track.stats) map.set(`local:${s.id}`, s);
  for (const track of snapshot.remote) for (const s of track.stats) map.set(`remote:${s.id}`, s);
  return map;
}

/**
 * Quanto um contador acumulado cresceu entre duas leituras, somado nas
 * entradas. Entrada sem leitura anterior (faixa nova) ou com contador menor
 * que antes (faixa recriada) fica de fora. Nulo quando nada pôde ser comparado.
 */
function growth(
  entries: StatEntry[],
  before: Map<string, StatEntry>,
  side: Side,
  key: string,
): number | null {
  let total: number | null = null;
  for (const entry of entries) {
    const now = num(entry, key);
    const then = num(before.get(`${side}:${entry.id}`), key);
    if (now === null || then === null || now < then) continue;
    total = (total ?? 0) + (now - then);
  }
  return total;
}

function kbps(bytes: number | null, seconds: number): number | null {
  return bytes === null || seconds <= 0 ? null : Math.round((bytes * 8) / seconds / 1000);
}

function percent(part: number | null, whole: number | null): number | null {
  if (part === null || whole === null || whole <= 0) return null;
  return round1(Math.min(100, (part / whole) * 100));
}

/**
 * A camada de vídeo mais alta que está de fato saindo. Com simulcast há uma
 * entrada por camada, e a que o navegador desligou fica sem dimensões.
 */
function topLayer(stats: StatEntry[]): StatEntry | undefined {
  return ofType(stats, 'outbound-rtp')
    .filter((s) => (num(s, 'frameWidth') ?? 0) > 0)
    .sort((a, b) => (num(b, 'frameWidth') ?? 0) - (num(a, 'frameWidth') ?? 0))[0];
}

function limitationOf(entry: StatEntry | undefined): TelemetryLimitation | null {
  const reason = entry?.['qualityLimitationReason'];
  return TELEMETRY_LIMITATIONS.find((known) => known === reason) ?? null;
}

function fps(entry: StatEntry | undefined): number | null {
  const value = num(entry, 'framesPerSecond');
  return value === null ? null : Math.round(value);
}

export function computeSample(
  previous: Snapshot | null,
  current: Snapshot,
  id: string,
  quality: TelemetryQuality | null,
): TelemetrySample {
  const sample = emptySample(id, new Date(current.at).toISOString());
  sample.quality = quality;

  const local = current.local.flatMap((t) => t.stats);
  const remote = current.remote.flatMap((t) => t.stats);
  const before = indexById(previous);
  const seconds = previous ? (current.at - previous.at) / 1000 : 0;

  // --- rede
  const reported = ofType(local, 'remote-inbound-rtp');
  const rtt =
    num(activePair(local) ?? activePair(remote), 'currentRoundTripTime') ??
    largest(reported.map((s) => num(s, 'roundTripTime')));
  sample.rttMs = rtt === null ? null : Math.round(rtt * 1000);

  const available = num(activePair(local), 'availableOutgoingBitrate');
  sample.availableOutKbps = available === null ? null : Math.round(available / 1000);

  const inbound = ofType(remote, 'inbound-rtp');
  sample.sendKbps = kbps(growth(ofType(local, 'outbound-rtp'), before, 'local', 'bytesSent'), seconds);
  sample.recvKbps = kbps(growth(inbound, before, 'remote', 'bytesReceived'), seconds);

  // Perda no envio: é o SFU quem conta, e ele já manda a fração. Vale a pior faixa.
  const lostUp = largest(reported.map((s) => num(s, 'fractionLost')));
  sample.upLossPct = lostUp === null ? null : round1(Math.min(100, Math.max(0, lostUp * 100)));

  const lost = growth(inbound, before, 'remote', 'packetsLost');
  const received = growth(inbound, before, 'remote', 'packetsReceived');
  sample.downLossPct = percent(lost, lost === null || received === null ? null : lost + received);

  // --- áudio
  const audioIn = inbound.filter((s) => s['kind'] === 'audio');
  const jitter = largest(audioIn.map((s) => num(s, 'jitter')));
  sample.jitterMs = jitter === null ? null : Math.round(jitter * 1000);
  sample.audioConcealedPct = percent(
    growth(audioIn, before, 'remote', 'concealedSamples'),
    growth(audioIn, before, 'remote', 'totalSamplesReceived'),
  );

  const microphone = current.local.filter((t) => t.source === 'microphone').flatMap((t) => t.stats);
  const level = num(
    microphone.find((s) => s.type === 'media-source' && s['kind'] === 'audio'),
    'audioLevel',
  );
  sample.micLevel = level === null ? null : Math.round(Math.min(1, Math.max(0, level)) * 100) / 100;

  // --- vídeo enviado
  const camera = topLayer(current.local.filter((t) => t.source === 'camera').flatMap((t) => t.stats));
  sample.camWidth = num(camera, 'frameWidth');
  sample.camHeight = num(camera, 'frameHeight');
  sample.camFps = fps(camera);
  sample.limitation = limitationOf(camera);

  const screen = topLayer(current.local.filter((t) => t.source === 'screen').flatMap((t) => t.stats));
  sample.screenWidth = num(screen, 'frameWidth');
  sample.screenHeight = num(screen, 'frameHeight');
  sample.screenFps = fps(screen);

  // --- vídeo recebido
  const videoIn = inbound.filter((s) => s['kind'] === 'video');
  sample.freezeCount = growth(videoIn, before, 'remote', 'freezeCount');
  const frozen = growth(videoIn, before, 'remote', 'totalFreezesDuration');
  sample.freezeMs = frozen === null ? null : Math.round(frozen * 1000);

  return sample;
}

/** Por onde a mídia está passando: UDP direto, TCP, ou um relay (TURN). */
export function computePath(snapshot: Snapshot): TelemetryPath | null {
  const sides = [
    snapshot.local.flatMap((t) => t.stats),
    snapshot.remote.flatMap((t) => t.stats),
  ];
  for (const stats of sides) {
    const pair = activePair(stats);
    if (!pair) continue;
    const local = stats.find((s) => s.type === 'local-candidate' && s.id === pair['localCandidateId']);
    if (!local) continue;
    if (local['candidateType'] === 'relay') return 'relay';
    if (local['protocol'] === 'tcp') return 'tcp';
    if (local['protocol'] === 'udp') return 'udp';
  }
  return null;
}
