import {
  TELEMETRY_SAMPLE_INTERVAL_MS,
  TELEMETRY_THRESHOLDS,
  severityOf,
  type TelemetryMetric,
} from '@meet/shared';
import type { SampleView, TimelineEvent } from './api';
import { describeEvent } from './timeline';

/**
 * A marca antes do valor. `good` só existe na qualidade: nas outras colunas,
 * o normal não leva marca nenhuma — senão a tabela vira um mar de bolinhas.
 */
export type Mark = 'good' | 'warn' | 'bad';

export type ReadingCell = {
  /** Só o número, em pt-BR: a unidade fica no cabeçalho. */
  text: string;
  mark: Mark | null;
  /** Zero e "—" ficam apagados, para o que importa saltar aos olhos. */
  muted: boolean;
};

export type GroupKey = 'conexao' | 'perda' | 'banda' | 'audio' | 'video';

export const READING_GROUPS: ReadonlyArray<{ key: GroupKey; label: string }> = [
  { key: 'conexao', label: 'Conexão' },
  { key: 'perda', label: 'Perda de pacotes' },
  { key: 'banda', label: 'Banda' },
  { key: 'audio', label: 'Áudio' },
  { key: 'video', label: 'Vídeo' },
];

export type ColumnKey =
  | 'quality'
  | 'rtt'
  | 'jitter'
  | 'upLoss'
  | 'downLoss'
  | 'send'
  | 'recv'
  | 'availableOut'
  | 'mic'
  | 'concealed'
  | 'camera'
  | 'screen'
  | 'limitation'
  | 'freezes';

export type ReadingColumn = {
  key: ColumnKey;
  group: GroupKey;
  label: string;
  /** Mostrada embaixo do nome; nula quando a coluna é texto. */
  unit: string | null;
  /** Texto à esquerda; número à direita, para as casas se alinharem. */
  align: 'left' | 'right';
  /** Largura mínima, em px: a coluna não dança quando o número muda de tamanho. */
  minWidth: number;
  /** O tooltip do cabeçalho: o que a coluna mede e, quando há, os limites. */
  tip: string;
  cell: (sample: SampleView) => ReadingCell;
};

const NOT_MEASURED: ReadingCell = { text: '—', mark: null, muted: true };

function num(value: number, digits: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
}

function seconds(ms: number): string {
  return `${num(ms / 1000, 1)} s`;
}

/** Só atenção e ruim viram marca; o normal fica limpo. */
function markOf(metric: TelemetryMetric, value: number | null): Mark | null {
  const severity = severityOf(metric, value);
  return severity === 'warn' || severity === 'bad' ? severity : null;
}

function numeric(value: number | null, digits: number, metric?: TelemetryMetric): ReadingCell {
  if (value === null) return NOT_MEASURED;
  const text = num(value, digits);
  // Apaga pelo que aparece, não pelo valor: 0,02% arredondado é um zero na tela.
  return { text, mark: metric ? markOf(metric, value) : null, muted: text === '0' };
}

function video(
  width: number | null,
  height: number | null,
  fps: number | null,
  metric?: TelemetryMetric,
): ReadingCell {
  if (width === null || height === null) return NOT_MEASURED;
  const text = fps === null ? `${width}×${height}` : `${width}×${height} · ${num(fps, 0)}`;
  return { text, mark: metric ? markOf(metric, fps) : null, muted: false };
}

// As mesmas palavras da linha do tempo para a qualidade: a tabela e os eventos
// não podem chamar a mesma coisa por nomes diferentes.
const QUALITY: Record<string, { text: string; mark: Mark | null }> = {
  excellent: { text: 'boa', mark: 'good' },
  good: { text: 'boa', mark: 'good' },
  poor: { text: 'instável', mark: 'warn' },
  lost: { text: 'sem conexão', mark: 'bad' },
  unknown: { text: 'desconhecida', mark: null },
};

const LIMITATION: Record<string, ReadingCell> = {
  none: { text: 'nenhuma', mark: null, muted: true },
  cpu: { text: 'CPU', mark: 'warn', muted: false },
  bandwidth: { text: 'banda', mark: 'warn', muted: false },
  other: { text: 'outra', mark: null, muted: false },
};

/** Os limites vêm do @meet/shared: o tooltip nunca diz um número que a marca não usa. */
function limits(threshold: { warn: number; bad: number }, unit: string): string {
  return `Atenção a partir de ${num(threshold.warn, 1)}${unit}, ruim a partir de ${num(threshold.bad, 1)}${unit}`;
}

const { rttMs, jitterMs, lossPct, audioConcealedPct, camFps } = TELEMETRY_THRESHOLDS;

export const HOUR_TIP = 'Horário da leitura, no relógio de quem está vendo';

export const READING_COLUMNS: readonly ReadingColumn[] = [
  {
    key: 'quality',
    group: 'conexao',
    label: 'Qualidade',
    unit: null,
    align: 'left',
    minWidth: 120,
    tip: 'Qualidade da conexão medida pelo LiveKit: boa, instável (atenção) ou sem conexão (ruim)',
    cell: (s) => {
      if (s.quality === null) return NOT_MEASURED;
      const found = QUALITY[s.quality];
      return found ? { ...found, muted: false } : { text: s.quality, mark: null, muted: false };
    },
  },
  {
    key: 'rtt',
    group: 'conexao',
    label: 'Latência',
    unit: 'ms',
    align: 'right',
    minWidth: 84,
    tip: `Tempo de ida e volta até o servidor (RTT). ${limits(rttMs, ' ms')}`,
    cell: (s) => numeric(s.rttMs, 0, 'rttMs'),
  },
  {
    key: 'jitter',
    group: 'conexao',
    label: 'Jitter',
    unit: 'ms',
    align: 'right',
    minWidth: 72,
    tip: `Variação no tempo de chegada dos pacotes. ${limits(jitterMs, ' ms')}`,
    cell: (s) => numeric(s.jitterMs, 0, 'jitterMs'),
  },
  {
    key: 'upLoss',
    group: 'perda',
    label: 'Envio',
    unit: '%',
    align: 'right',
    minWidth: 76,
    tip: `Pacotes que esta pessoa mandou e se perderam no caminho. ${limits(lossPct, '%')}`,
    cell: (s) => numeric(s.upLossPct, 1, 'lossPct'),
  },
  {
    key: 'downLoss',
    group: 'perda',
    label: 'Receb.',
    unit: '%',
    align: 'right',
    minWidth: 76,
    tip: `Pacotes que vinham para esta pessoa e se perderam. ${limits(lossPct, '%')}`,
    cell: (s) => numeric(s.downLossPct, 1, 'lossPct'),
  },
  {
    key: 'send',
    group: 'banda',
    label: 'Envio',
    unit: 'kbps',
    align: 'right',
    minWidth: 84,
    tip: 'Quanto esta pessoa está enviando',
    cell: (s) => numeric(s.sendKbps, 0),
  },
  {
    key: 'recv',
    group: 'banda',
    label: 'Receb.',
    unit: 'kbps',
    align: 'right',
    minWidth: 84,
    tip: 'Quanto esta pessoa está recebendo',
    cell: (s) => numeric(s.recvKbps, 0),
  },
  {
    key: 'availableOut',
    group: 'banda',
    label: 'Subida est.',
    unit: 'kbps',
    align: 'right',
    minWidth: 100,
    tip: 'Banda de subida que o navegador estima ter disponível',
    cell: (s) => numeric(s.availableOutKbps, 0),
  },
  {
    key: 'mic',
    group: 'audio',
    label: 'Mic',
    unit: '%',
    align: 'right',
    minWidth: 64,
    tip: 'Nível do microfone',
    // Chega de 0 a 1; na tela, de 0 a 100 como a unidade do cabeçalho diz.
    cell: (s) => numeric(s.micLevel === null ? null : Math.round(s.micLevel * 100), 0),
  },
  {
    key: 'concealed',
    group: 'audio',
    label: 'Picotando',
    unit: '%',
    align: 'right',
    minWidth: 92,
    tip: `Parte do áudio recebido que precisou ser disfarçada por pacotes perdidos. ${limits(audioConcealedPct, '%')}`,
    cell: (s) => numeric(s.audioConcealedPct, 1, 'audioConcealedPct'),
  },
  {
    key: 'camera',
    group: 'video',
    label: 'Câmera',
    unit: 'resolução · fps',
    align: 'left',
    minWidth: 140,
    tip: `Resolução e quadros por segundo que a câmera está enviando. Atenção abaixo de ${num(camFps.warn, 1)} fps`,
    cell: (s) => video(s.camWidth, s.camHeight, s.camFps, 'camFps'),
  },
  {
    key: 'screen',
    group: 'video',
    label: 'Apresentação',
    unit: 'resolução · fps',
    align: 'left',
    minWidth: 140,
    tip: 'Resolução e quadros por segundo da tela compartilhada',
    // Sem limite: a tela compartilhada manda poucos quadros de propósito.
    cell: (s) => video(s.screenWidth, s.screenHeight, s.screenFps),
  },
  {
    key: 'limitation',
    group: 'video',
    label: 'Limitação',
    unit: null,
    align: 'left',
    minWidth: 100,
    tip: 'O que está segurando a qualidade do vídeo enviado. CPU ou banda pedem atenção',
    cell: (s) => {
      if (s.limitation === null) return NOT_MEASURED;
      return LIMITATION[s.limitation] ?? { text: s.limitation, mark: null, muted: false };
    },
  },
  {
    key: 'freezes',
    group: 'video',
    label: 'Travamentos',
    unit: 'vezes · tempo',
    align: 'right',
    minWidth: 120,
    tip: 'Vezes que o vídeo recebido congelou no intervalo e por quanto tempo. Qualquer travamento conta como ruim',
    cell: (s) => {
      if (s.freezeCount === null) return NOT_MEASURED;
      if (s.freezeCount === 0) return { text: '0', mark: null, muted: true };
      return { text: `${s.freezeCount} · ${seconds(s.freezeMs ?? 0)}`, mark: 'bad', muted: false };
    },
  },
];

type RowPlacement = {
  /** Divisória mais forte em cima: a linha de cima é de outro minuto. */
  minuteBreak: boolean;
};

export type SampleRow = RowPlacement & {
  kind: 'sample';
  key: string;
  at: string;
  /** Uma por coluna à mostra, na mesma ordem. */
  cells: ReadingCell[];
  /** Alguma coluna à mostra levou marca de atenção ou de ruim. */
  alert: boolean;
  /** A primeira leitura do minuto, no relógio: a hora vem em destaque. */
  minuteStart: boolean;
};

export type EventRow = RowPlacement & {
  kind: 'event';
  key: string;
  at: string;
  text: string;
  /** A conexão caiu: a linha ganha a etiqueta "queda" e o fundo vermelho. */
  drop: boolean;
};

export type ReadingRow = SampleRow | EventRow;

/** Leituras e eventos numa lista só, na ordem do relógio. */
export function readingRows(
  samples: SampleView[],
  events: TimelineEvent[],
  columns: readonly ReadingColumn[],
): ReadingRow[] {
  const rows: ReadingRow[] = [
    ...samples.map((s): SampleRow => {
      const cells = columns.map((c) => c.cell(s));
      return {
        kind: 'sample',
        key: `leitura:${s.at}`,
        at: s.at,
        cells,
        alert: cells.some((c) => c.mark === 'warn' || c.mark === 'bad'),
        minuteStart: false,
        minuteBreak: false,
      };
    }),
    ...events.map((e): EventRow => ({
      kind: 'event',
      key: `evento:${e.id}`,
      at: e.at,
      text: describeEvent(e),
      drop: e.type === 'reconnecting',
      minuteBreak: false,
    })),
  ];
  // sort é estável: no mesmo instante, a leitura vem antes do evento.
  return rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function minuteOf(iso: string): number {
  return Math.floor(Date.parse(iso) / 60_000);
}

/**
 * O que a tabela mostra, na ordem em que mostra. As divisórias de minuto saem
 * daqui, depois do filtro e da ordem, porque dependem de quem fica ao lado.
 */
export function arrangeRows(
  rows: ReadingRow[],
  { onlyAlerts, newestFirst }: { onlyAlerts: boolean; newestFirst: boolean },
): ReadingRow[] {
  const kept = onlyAlerts ? rows.filter((r) => r.kind === 'event' || r.alert) : rows;

  let previousSample: number | null = null;
  const marked = kept.map((r): ReadingRow => {
    if (r.kind === 'event') return r;
    const minute = minuteOf(r.at);
    const minuteStart = minute !== previousSample;
    previousSample = minute;
    return { ...r, minuteStart };
  });

  const ordered = newestFirst ? marked.reverse() : marked;
  return ordered.map((r, i) => {
    const above = ordered[i - 1];
    return { ...r, minuteBreak: above !== undefined && minuteOf(above.at) !== minuteOf(r.at) };
  });
}

/** "58 leituras · uma a cada 10 s", ou, com o filtro, "9 de 58 leituras com alerta". */
export function countLabel(total: number, alerts: number | null): string {
  const noun = total === 1 ? 'leitura' : 'leituras';
  if (alerts !== null) return `${alerts} de ${total} ${noun} com alerta`;
  return `${total} ${noun} · uma a cada ${num(TELEMETRY_SAMPLE_INTERVAL_MS / 1000, 1)} s`;
}
