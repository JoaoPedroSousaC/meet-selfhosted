import type { ConnectionStatus } from '@meet/shared';
import type { HistoryMeeting, HistoryParticipation } from './api';

export function firstName(name: string): string {
  const trimmed = name.trim();
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

/** Até quatro nomes inteiros; mais que isso, três e quantos faltam. */
export function namesSummary(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0] ?? '';
  if (names.length > 4) return `${names.slice(0, 3).join(', ')} e mais ${names.length - 3}`;
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1) ?? ''}`;
}

/** Uma vez por pessoa: quem caiu e voltou tem duas participações, mas é uma pessoa só. */
function uniqueByIdentity(participations: HistoryParticipation[]): HistoryParticipation[] {
  const seen = new Set<string>();
  return participations.filter((p) => {
    if (seen.has(p.identity)) return false;
    seen.add(p.identity);
    return true;
  });
}

export function peopleSummary(participations: HistoryParticipation[]): string {
  return namesSummary(uniqueByIdentity(participations).map((p) => firstName(p.name)));
}

export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return 'menos de 1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function dropsLabel(drops: number): string {
  return drops === 0 ? 'sem quedas' : countLabel(drops, 'queda', 'quedas');
}

export type Tone = 'bad' | 'warn' | 'ok' | 'muted';

/**
 * Vermelho só para queda coletiva: é ela que aponta para o servidor. Queda
 * individual é âmbar, porque costuma ser a internet de quem caiu.
 */
export function meetingHealthTag(drops: number, collective: number): { label: string; tone: Tone } {
  if (collective > 0) {
    return {
      label: `${dropsLabel(drops)} · ${countLabel(collective, 'coletiva', 'coletivas')}`,
      tone: 'bad',
    };
  }
  if (drops > 0) return { label: dropsLabel(drops), tone: 'warn' };
  return { label: 'sem quedas', tone: 'ok' };
}

/**
 * Quantas pessoas entraram por cada aparelho. Quem a telemetria não disse fica
 * de fora das duas contas, em vez de ser chutado para uma delas.
 */
export function devicesOf(participations: HistoryParticipation[]): {
  desktop: number;
  mobile: number;
} {
  const desktop = new Set<string>();
  const mobile = new Set<string>();
  for (const p of participations) {
    if (p.mobile === true) mobile.add(p.identity);
    if (p.mobile === false) desktop.add(p.identity);
  }
  return { desktop: desktop.size, mobile: mobile.size };
}

/** Do mais grave ao menos: a barra começa pelo que pede atenção. */
const MIX_ORDER: readonly ConnectionStatus[] = [
  'caiu',
  'segundo-plano',
  'instavel',
  'boa',
  'sem-telemetria',
];

function statusWord(status: ConnectionStatus, count: number): string {
  const one = count === 1;
  switch (status) {
    case 'caiu':
      return one ? 'caiu' : 'caíram';
    case 'segundo-plano':
      return 'em segundo plano';
    case 'instavel':
      return one ? 'instável' : 'instáveis';
    case 'boa':
      return one ? 'boa' : 'boas';
    case 'sem-telemetria':
      return 'sem telemetria';
  }
}

export type MixPart = { status: ConnectionStatus; count: number; label: string };

export function statusMix(statuses: ConnectionStatus[]): MixPart[] {
  return MIX_ORDER.map((status) => {
    const count = statuses.filter((s) => s === status).length;
    return { status, count, label: `${count} ${statusWord(status, count)}` };
  }).filter((part) => part.count > 0);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** O dia no relógio de quem olha (AAAA-MM-DD), que é o que os campos de data usam. */
export function dayKey(iso: string): string {
  return localKey(new Date(iso));
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/**
 * "Hoje · sexta, 9 de outubro". Montado à mão em vez de pelo Intl: o Intl diz
 * "sexta-feira", e o texto da tela não pode depender da versão do ICU.
 */
export function dayLabel(key: string, now: Date): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yearSuffix = date.getFullYear() === now.getFullYear() ? '' : ` de ${date.getFullYear()}`;
  const label = `${WEEKDAYS[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]}${yearSuffix}`;
  if (key === localKey(now)) return `Hoje · ${label}`;
  if (key === localKey(yesterday)) return `Ontem · ${label}`;
  return label;
}

/** Sem maiúsculas nem acentos: quem busca "revisao" quer achar "Revisão". */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function matchesRoom(meeting: HistoryMeeting, query: string): boolean {
  const wanted = normalize(query);
  if (wanted === '') return true;
  return normalize(`${meeting.title ?? ''} ${meeting.room}`).includes(wanted);
}

/**
 * Junta o que acabou de chegar ao que já estava carregado. A atualização
 * periódica só traz a primeira página; as reuniões das páginas antigas ficam,
 * e as que se repetem ficam com a versão nova.
 */
export function mergeMeetings(
  current: HistoryMeeting[],
  incoming: HistoryMeeting[],
): HistoryMeeting[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}
