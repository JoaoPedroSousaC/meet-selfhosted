import {
  TELEMETRY_SAMPLE_INTERVAL_MS,
  TELEMETRY_THRESHOLDS,
  type ConnectionStatus,
} from '@meet/shared';
import type { DeviceSummary, NetworkView } from './api';
import { DEVICE, NETWORK_TYPE } from './timeline';

/**
 * Do mais grave ao normal. Quem caiu e quem sumiu em segundo plano vêm antes
 * de quem está instável porque não estão nem ouvindo; sem telemetria não é
 * problema de rede, mas também não dá para dizer que está bem.
 */
export const STATUS_ORDER: readonly ConnectionStatus[] = [
  'caiu',
  'segundo-plano',
  'instavel',
  'sem-telemetria',
  'boa',
];

const rank = (status: ConnectionStatus): number => STATUS_ORDER.indexOf(status);

/**
 * Os problemas sobem; dentro de cada grupo, a ordem é pelo nome. Assim a lista
 * só muda quando muda o status de alguém, e não pula a cada atualização.
 */
export function bySeverity<T extends { status: ConnectionStatus; name: string }>(
  people: readonly T[],
): T[] {
  return [...people].sort(
    (a, b) => rank(a.status) - rank(b.status) || a.name.localeCompare(b.name, 'pt-BR'),
  );
}

/** O que o filtro "Só com problema" mantém: tudo que não está boa. */
export function hasProblem(person: { status: ConnectionStatus }): boolean {
  return person.status !== 'boa';
}

export function countStatuses(
  people: ReadonlyArray<{ status: ConnectionStatus }>,
): Array<{ status: ConnectionStatus; count: number }> {
  return STATUS_ORDER.map((status) => ({
    status,
    count: people.filter((p) => p.status === status).length,
  })).filter(({ count }) => count > 0);
}

const COUNT_LABEL: Record<ConnectionStatus, readonly [one: string, many: string]> = {
  caiu: ['caiu', 'caíram'],
  'segundo-plano': ['em segundo plano', 'em segundo plano'],
  instavel: ['instável', 'instáveis'],
  'sem-telemetria': ['sem telemetria', 'sem telemetria'],
  boa: ['boa', 'boas'],
};

export function statusCount(status: ConnectionStatus, count: number): string {
  const [one, many] = COUNT_LABEL[status];
  return `${count} ${count === 1 ? one : many}`;
}

/** "Wi-Fi (4g)", "celular (3g)", "cabo" — ou só a velocidade, que é o que o Chrome do computador informa. */
export function networkLabel(network: NetworkView | null): string | null {
  if (!network) return null;
  const type = network.type ? (NETWORK_TYPE[network.type] ?? network.type) : null;
  if (!type) return network.speed;
  return network.speed ? `${type} (${network.speed})` : type;
}

export function devicesLabel(devices: DeviceSummary): string | null {
  const parts = (Object.entries(devices) as Array<[keyof DeviceSummary, string | null]>)
    .filter((entry): entry is [keyof DeviceSummary, string] => entry[1] !== null)
    .map(([kind, name]) => `${DEVICE[kind] ?? kind}: ${name}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Leituras que cabem no traço: as dos últimos 2 minutos, uma a cada 10 s. */
export const SPARK_SLOTS = Math.round(120_000 / TELEMETRY_SAMPLE_INTERVAL_MS);
export const SPARK_WIDTH = 64;
export const SPARK_HEIGHT = 22;
const SPARK_BASE = SPARK_HEIGHT - 1;
const SPARK_RANGE = SPARK_HEIGHT - 3;

export type SparkPoint = { x: number; y: number };

const tenth = (value: number): number => Math.round(value * 10) / 10;

/**
 * Os trechos do traço de latência, em coordenadas do SVG. Cada leitura ocupa
 * uma posição fixa contada da direita, para que todas as linhas tenham o mesmo
 * eixo de tempo mesmo quando alguém acabou de entrar. Leitura sem RTT corta o
 * traço: ligar os pontos por cima do buraco inventaria uma medida.
 *
 * A escala vai pelo menos até o limite de atenção: sem isso, 40 → 60 ms
 * ocuparia a altura inteira e pareceria tão grave quanto 300 ms.
 */
export function sparkline(
  values: ReadonlyArray<number | null>,
  slots = SPARK_SLOTS,
): SparkPoint[][] {
  const recent = values.slice(-slots);
  const measured = recent.filter((v): v is number => v !== null);
  if (measured.length === 0) return [];

  const max = Math.max(TELEMETRY_THRESHOLDS.rttMs.warn, ...measured);
  const step = slots > 1 ? SPARK_WIDTH / (slots - 1) : 0;
  const offset = slots - recent.length;
  const segments: SparkPoint[][] = [];
  let current: SparkPoint[] = [];

  recent.forEach((value, i) => {
    if (value === null) {
      if (current.length > 0) segments.push(current);
      current = [];
      return;
    }
    current.push({
      x: tenth(slots > 1 ? (offset + i) * step : SPARK_WIDTH),
      y: tenth(SPARK_BASE - (value / max) * SPARK_RANGE),
    });
  });
  if (current.length > 0) segments.push(current);
  return segments;
}
