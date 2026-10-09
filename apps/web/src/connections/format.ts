import type { ConnectionStatus, TelemetryValue } from '@meet/shared';
import type { SampleView } from './api';

export const STATUS_LABEL: Record<ConnectionStatus, string> = {
  boa: 'Boa',
  instavel: 'Instável',
  caiu: 'Caiu',
  'segundo-plano': 'Em segundo plano',
  'sem-telemetria': 'Sem telemetria',
};

/** Só para o ponto ao lado do rótulo — o texto nunca veste a cor do status. */
export const STATUS_COLOR: Record<ConnectionStatus, string> = {
  boa: '#0ca30c',
  instavel: '#fab219',
  caiu: '#d03b3b',
  // Azul: não é problema de rede, e precisa se separar do cinza de sem-telemetria.
  'segundo-plano': '#6f8fe8',
  'sem-telemetria': '#898781',
};

/** O `reasonName` do ConnectionError do LiveKit, dito para um admin. */
export const JOIN_FAILURE_REASON: Record<string, string> = {
  ServerUnreachable: 'servidor inalcançável — rede ou firewall bloqueando',
  Timeout: 'tempo esgotado ao conectar',
  WebSocket: 'não abriu a conexão com o servidor',
  NotAllowed: 'acesso negado pelo servidor',
  InternalError: 'erro interno ao conectar',
  Cancelled: 'tentativa cancelada',
  LeaveRequest: 'o servidor recusou a entrada',
  ServiceNotFound: 'serviço de vídeo não encontrado',
};

export const PATH_LABEL: Record<string, string> = {
  udp: 'UDP direto',
  tcp: 'TCP',
  relay: 'Relay (TURN)',
};

const EMPTY = '—';

function decimal(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

export function formatMs(value: number | null): string {
  return value === null ? EMPTY : `${value} ms`;
}

export function formatPercent(value: number | null): string {
  return value === null ? EMPTY : `${decimal(value)}%`;
}

export function formatKbps(value: number | null): string {
  if (value === null) return EMPTY;
  return value >= 1000 ? `${decimal(value / 1000)} Mbps` : `${value} kbps`;
}

export function formatTimes(count: number): string {
  return `${count} ${count === 1 ? 'vez' : 'vezes'}`;
}

export function formatAgo(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min`;
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatHourMinute(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return 'menos de 1 s';
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.round((ms % 3_600_000) / 60_000);
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export function clientLabel(client: Record<string, TelemetryValue> | null): string | null {
  if (!client) return null;
  const parts = [
    typeof client['browser'] === 'string' ? client['browser'] : null,
    typeof client['os'] === 'string' ? client['os'] : null,
    client['mobile'] === true ? 'celular' : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export type SampleSummary = {
  worstRttMs: number | null;
  freezeCount: number;
  freezeMs: number;
  /** Fatia das leituras com câmera ligada em que a qualidade ficou limitada. */
  cpuLimitedPct: number | null;
  bandwidthLimitedPct: number | null;
};

export function summarizeSamples(samples: SampleView[]): SampleSummary {
  const rtts = samples.map((s) => s.rttMs).filter((v): v is number => v !== null);
  const withCamera = samples.filter((s) => s.limitation !== null);
  const share = (reason: 'cpu' | 'bandwidth'): number | null =>
    withCamera.length === 0
      ? null
      : Math.round((withCamera.filter((s) => s.limitation === reason).length / withCamera.length) * 100);

  return {
    worstRttMs: rtts.length > 0 ? Math.max(...rtts) : null,
    freezeCount: samples.reduce((total, s) => total + (s.freezeCount ?? 0), 0),
    freezeMs: samples.reduce((total, s) => total + (s.freezeMs ?? 0), 0),
    cpuLimitedPct: share('cpu'),
    bandwidthLimitedPct: share('bandwidth'),
  };
}
