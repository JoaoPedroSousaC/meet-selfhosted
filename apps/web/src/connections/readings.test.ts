import { describe, expect, it } from 'vitest';
import { TELEMETRY_THRESHOLDS, emptySample } from '@meet/shared';
import type { SampleView, TimelineEvent } from './api';
import {
  READING_COLUMNS,
  READING_GROUPS,
  arrangeRows,
  countLabel,
  readingRows,
  type ColumnKey,
  type ReadingColumn,
  type ReadingRow,
} from './readings';

const { id: _id, ...blank } = emptySample('x', '2026-10-01T14:00:00.000Z');

function sample(over: Partial<SampleView>): SampleView {
  return { ...blank, ...over };
}

function column(key: ColumnKey): ReadingColumn {
  const found = READING_COLUMNS.find((c) => c.key === key);
  if (!found) throw new Error(`coluna ${key} não existe`);
  return found;
}

function cell(key: ColumnKey, over: Partial<SampleView>) {
  return column(key).cell(sample(over));
}

function event(id: string, type: string, at: string): TimelineEvent {
  return { id, type, at, data: {} };
}

/** O que cada linha mostra, na ordem: a hora da leitura ou o texto do evento. */
function summary(rows: ReadingRow[]): string[] {
  return rows.map((r) => (r.kind === 'sample' ? r.at : `evento ${r.text}`));
}

describe('colunas das leituras', () => {
  it('agrupa as colunas na ordem da tabela, com a unidade só no cabeçalho', () => {
    expect(READING_GROUPS.map((g) => g.label)).toEqual([
      'Conexão',
      'Perda de pacotes',
      'Banda',
      'Áudio',
      'Vídeo',
    ]);
    expect(READING_COLUMNS.map((c) => [c.group, c.label, c.unit])).toEqual([
      ['conexao', 'Qualidade', null],
      ['conexao', 'Latência', 'ms'],
      ['conexao', 'Jitter', 'ms'],
      ['perda', 'Envio', '%'],
      ['perda', 'Receb.', '%'],
      ['banda', 'Envio', 'kbps'],
      ['banda', 'Receb.', 'kbps'],
      ['banda', 'Subida est.', 'kbps'],
      ['audio', 'Mic', '%'],
      ['audio', 'Picotando', '%'],
      ['video', 'Câmera', 'resolução · fps'],
      ['video', 'Apresentação', 'resolução · fps'],
      ['video', 'Limitação', null],
      ['video', 'Travamentos', 'vezes · tempo'],
    ]);
  });

  it('cada coluna explica o que mede, e as que têm limite citam os limites compartilhados', () => {
    const { rttMs, jitterMs, lossPct, audioConcealedPct, camFps } = TELEMETRY_THRESHOLDS;

    for (const c of READING_COLUMNS) expect(c.tip.length).toBeGreaterThan(10);
    expect(column('rtt').tip).toContain(`${rttMs.warn} ms`);
    expect(column('rtt').tip).toContain(`${rttMs.bad} ms`);
    expect(column('jitter').tip).toContain(`${jitterMs.warn} ms`);
    expect(column('jitter').tip).toContain(`${jitterMs.bad} ms`);
    expect(column('upLoss').tip).toContain(`${lossPct.warn}%`);
    expect(column('downLoss').tip).toContain(`${lossPct.bad}%`);
    expect(column('concealed').tip).toContain(`${audioConcealedPct.warn}%`);
    expect(column('concealed').tip).toContain(`${audioConcealedPct.bad}%`);
    expect(column('camera').tip).toContain(`${camFps.warn} fps`);
  });
});

describe('células das leituras', () => {
  it('traduz a qualidade e põe a bolinha da cor do estado', () => {
    expect(cell('quality', { quality: 'excellent' })).toEqual({
      text: 'boa',
      mark: 'good',
      muted: false,
    });
    expect(cell('quality', { quality: 'good' })).toEqual({
      text: 'boa',
      mark: 'good',
      muted: false,
    });
    expect(cell('quality', { quality: 'poor' })).toEqual({
      text: 'instável',
      mark: 'warn',
      muted: false,
    });
    expect(cell('quality', { quality: 'lost' })).toEqual({
      text: 'sem conexão',
      mark: 'bad',
      muted: false,
    });
    expect(cell('quality', { quality: 'unknown' })).toEqual({
      text: 'desconhecida',
      mark: null,
      muted: false,
    });
    expect(cell('quality', { quality: null })).toEqual({ text: '—', mark: null, muted: true });
  });

  it('traduz a limitação: CPU e banda pedem atenção, nenhuma fica apagada', () => {
    expect(cell('limitation', { limitation: 'none' })).toEqual({
      text: 'nenhuma',
      mark: null,
      muted: true,
    });
    expect(cell('limitation', { limitation: 'cpu' })).toEqual({
      text: 'CPU',
      mark: 'warn',
      muted: false,
    });
    expect(cell('limitation', { limitation: 'bandwidth' })).toEqual({
      text: 'banda',
      mark: 'warn',
      muted: false,
    });
    expect(cell('limitation', { limitation: 'other' })).toEqual({
      text: 'outra',
      mark: null,
      muted: false,
    });
    expect(cell('limitation', { limitation: null })).toEqual({
      text: '—',
      mark: null,
      muted: true,
    });
  });

  it('marca a latência pelo limite compartilhado', () => {
    const { warn, bad } = TELEMETRY_THRESHOLDS.rttMs;
    expect(cell('rtt', { rttMs: warn - 1 }).mark).toBeNull();
    expect(cell('rtt', { rttMs: warn }).mark).toBe('warn');
    expect(cell('rtt', { rttMs: bad }).mark).toBe('bad');
  });

  it('marca jitter, perda e áudio picotando pelos seus limites', () => {
    const { jitterMs, lossPct, audioConcealedPct } = TELEMETRY_THRESHOLDS;
    expect(cell('jitter', { jitterMs: jitterMs.warn }).mark).toBe('warn');
    expect(cell('jitter', { jitterMs: jitterMs.bad }).mark).toBe('bad');
    expect(cell('upLoss', { upLossPct: lossPct.warn }).mark).toBe('warn');
    expect(cell('downLoss', { downLossPct: lossPct.bad }).mark).toBe('bad');
    expect(cell('concealed', { audioConcealedPct: audioConcealedPct.warn }).mark).toBe('warn');
    expect(cell('concealed', { audioConcealedPct: audioConcealedPct.bad }).mark).toBe('bad');
    // Banda e microfone não têm limite: nunca levam marca.
    expect(cell('send', { sendKbps: 10 }).mark).toBeNull();
    expect(cell('mic', { micLevel: 0.9 }).mark).toBeNull();
  });

  it('mostra só o número, em pt-BR, sem a unidade', () => {
    expect(cell('rtt', { rttMs: 48 }).text).toBe('48');
    expect(cell('send', { sendKbps: 1720 }).text).toBe('1.720');
    expect(cell('availableOut', { availableOutKbps: 3400 }).text).toBe('3.400');
    expect(cell('upLoss', { upLossPct: 2.4 }).text).toBe('2,4');
    // O nível do microfone chega de 0 a 1.
    expect(cell('mic', { micLevel: 0.42 }).text).toBe('42');
  });

  it('apaga os zeros e o que não foi medido', () => {
    expect(cell('upLoss', { upLossPct: 0 })).toEqual({ text: '0', mark: null, muted: true });
    expect(cell('concealed', { audioConcealedPct: 0.02 })).toEqual({
      text: '0',
      mark: null,
      muted: true,
    });
    expect(cell('rtt', { rttMs: null })).toEqual({ text: '—', mark: null, muted: true });
    expect(cell('upLoss', { upLossPct: 0.6 }).muted).toBe(false);
  });

  it('câmera: resolução · fps, com atenção abaixo do limite', () => {
    const { warn } = TELEMETRY_THRESHOLDS.camFps;
    expect(cell('camera', { camWidth: 1280, camHeight: 720, camFps: 30 })).toEqual({
      text: '1280×720 · 30',
      mark: null,
      muted: false,
    });
    expect(cell('camera', { camWidth: 640, camHeight: 360, camFps: warn - 1 }).mark).toBe('warn');
    expect(cell('camera', { camWidth: null, camHeight: null, camFps: null }).text).toBe('—');
    // A tela compartilhada anda devagar de propósito: poucos fps não é problema.
    expect(cell('screen', { screenWidth: 1920, screenHeight: 1080, screenFps: 5 })).toEqual({
      text: '1920×1080 · 5',
      mark: null,
      muted: false,
    });
  });

  it('travamentos: vezes · tempo, e qualquer travamento é ruim', () => {
    expect(cell('freezes', { freezeCount: 2, freezeMs: 1500 })).toEqual({
      text: '2 · 1,5 s',
      mark: 'bad',
      muted: false,
    });
    expect(cell('freezes', { freezeCount: 0, freezeMs: 0 })).toEqual({
      text: '0',
      mark: null,
      muted: true,
    });
    expect(cell('freezes', { freezeCount: null, freezeMs: null }).text).toBe('—');
  });
});

describe('linhas da tabela de leituras', () => {
  const samples = [
    sample({ at: '2026-10-01T14:00:50.000Z', rttMs: 40 }),
    sample({ at: '2026-10-01T14:01:00.000Z', rttMs: TELEMETRY_THRESHOLDS.rttMs.bad }),
    sample({ at: '2026-10-01T14:01:10.000Z', rttMs: 40 }),
  ];
  const events = [
    event('e2', 'reconnecting', '2026-10-01T14:01:05.000Z'),
    event('e1', 'page_hidden', '2026-10-01T14:00:45.000Z'),
  ];

  it('intercala os eventos com as leituras pelo horário', () => {
    const rows = readingRows(samples, events, READING_COLUMNS);
    expect(summary(rows)).toEqual([
      'evento saiu da tela — app em segundo plano ou aba escondida',
      '2026-10-01T14:00:50.000Z',
      '2026-10-01T14:01:00.000Z',
      'evento conexão caiu — reconectando…',
      '2026-10-01T14:01:10.000Z',
    ]);
  });

  it('reconnecting é uma queda; o resto é evento', () => {
    const rows = readingRows(samples, events, READING_COLUMNS);
    const flags = rows.flatMap((r) => (r.kind === 'event' ? [r.drop] : []));
    expect(flags).toEqual([false, true]);
  });

  it('a leitura tem alerta quando alguma coluna à mostra levou marca', () => {
    const rows = readingRows(samples, events, READING_COLUMNS);
    expect(rows.flatMap((r) => (r.kind === 'sample' ? [r.alert] : []))).toEqual([
      false,
      true,
      false,
    ]);

    // Sem as colunas de conexão, a latência ruim sai da tela — e o alerta junto.
    const semConexao = READING_COLUMNS.filter((c) => c.group !== 'conexao');
    const hidden = readingRows(samples, events, semConexao);
    expect(hidden.some((r) => r.kind === 'sample' && r.alert)).toBe(false);
  });

  it('só com alerta mantém as leituras marcadas e todos os eventos', () => {
    const rows = arrangeRows(readingRows(samples, events, READING_COLUMNS), {
      onlyAlerts: true,
      newestFirst: false,
    });
    expect(summary(rows)).toEqual([
      'evento saiu da tela — app em segundo plano ou aba escondida',
      '2026-10-01T14:01:00.000Z',
      'evento conexão caiu — reconectando…',
    ]);
  });

  it('mais recentes primeiro inverte a ordem', () => {
    const rows = arrangeRows(readingRows(samples, events, READING_COLUMNS), {
      onlyAlerts: false,
      newestFirst: true,
    });
    expect(summary(rows)).toEqual([
      '2026-10-01T14:01:10.000Z',
      'evento conexão caiu — reconectando…',
      '2026-10-01T14:01:00.000Z',
      '2026-10-01T14:00:50.000Z',
      'evento saiu da tela — app em segundo plano ou aba escondida',
    ]);
  });

  it('separa os minutos na ordem mostrada e destaca a primeira leitura de cada um', () => {
    const all = readingRows(samples, events, READING_COLUMNS);
    const oldest = arrangeRows(all, { onlyAlerts: false, newestFirst: false });
    expect(oldest.map((r) => r.minuteBreak)).toEqual([false, false, true, false, false]);
    expect(oldest.flatMap((r) => (r.kind === 'sample' ? [r.minuteStart] : []))).toEqual([
      true,
      true,
      false,
    ]);

    // Invertida, a divisória vai para cima da última leitura do minuto anterior.
    const newest = arrangeRows(all, { onlyAlerts: false, newestFirst: true });
    expect(newest.map((r) => r.minuteBreak)).toEqual([false, false, false, true, false]);
    expect(newest.flatMap((r) => (r.kind === 'sample' ? [r.minuteStart] : []))).toEqual([
      false,
      true,
      true,
    ]);
  });
});

describe('countLabel', () => {
  it('diz quantas leituras há e de quanto em quanto tempo', () => {
    expect(countLabel(58, null)).toBe('58 leituras · uma a cada 10 s');
    expect(countLabel(1, null)).toBe('1 leitura · uma a cada 10 s');
  });

  it('com o filtro, diz quantas têm alerta', () => {
    expect(countLabel(58, 9)).toBe('9 de 58 leituras com alerta');
    expect(countLabel(1, 0)).toBe('0 de 1 leitura com alerta');
  });
});
