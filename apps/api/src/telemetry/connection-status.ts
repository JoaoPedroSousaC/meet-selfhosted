import type { ConnectionStatus, TelemetryEventType } from '@meet/shared';

/** O navegador reporta a cada 10 s; três reportes perdidos já é queda. */
export const STALE_AFTER_MS = 30_000;

export type StatusInput = {
  /** O reporte mais recente que chegou, de qualquer tipo. */
  lastReportAt: Date | null;
  /** O último entre reconnecting, reconnected, network_offline, network_online. */
  lastConnectivity: TelemetryEventType | null;
  quality: string | null;
  /** A última notícia da tela foi page_hidden. */
  hidden?: boolean;
  now: Date;
};

export function deriveStatus(input: StatusInput): ConnectionStatus {
  if (!input.lastReportAt) return 'sem-telemetria';
  if (input.lastConnectivity === 'reconnecting' || input.lastConnectivity === 'network_offline') {
    return 'caiu';
  }
  // Silêncio depois de a tela sair de vista é o navegador congelando a aba
  // (celular), não a rede caindo.
  if (input.now.getTime() - input.lastReportAt.getTime() > STALE_AFTER_MS) {
    return input.hidden ? 'segundo-plano' : 'caiu';
  }
  if (input.quality === 'poor' || input.quality === 'lost') return 'instavel';
  return 'boa';
}
