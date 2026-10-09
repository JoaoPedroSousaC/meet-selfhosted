import { describe, expect, it } from 'vitest';
import { TELEMETRY_EVENT_TYPES, emptySample, severityOf } from './telemetry';

describe('TELEMETRY_EVENT_TYPES', () => {
  it('não tem tipo repetido', () => {
    expect(new Set(TELEMETRY_EVENT_TYPES).size).toBe(TELEMETRY_EVENT_TYPES.length);
  });
});

describe('emptySample', () => {
  it('nasce com tudo nulo, menos id e horário', () => {
    const { id, at, ...measures } = emptySample('s1', '2026-10-01T15:00:00.000Z');
    expect(id).toBe('s1');
    expect(at).toBe('2026-10-01T15:00:00.000Z');
    expect(Object.values(measures).every((v) => v === null)).toBe(true);
    // Se um campo novo entrar no tipo e não aqui, a API recusaria o lote.
    expect(Object.keys(measures)).toHaveLength(19);
  });

  it('devolve um objeto novo a cada chamada', () => {
    expect(emptySample('a', 'x')).not.toBe(emptySample('a', 'x'));
  });
});

describe('severityOf', () => {
  it('latência: atenção a partir de 150 ms, ruim a partir de 300 ms', () => {
    expect(severityOf('rttMs', 149)).toBe('ok');
    expect(severityOf('rttMs', 150)).toBe('warn');
    expect(severityOf('rttMs', 300)).toBe('bad');
  });

  it('perda, jitter e áudio picotando têm os próprios limites', () => {
    expect(severityOf('lossPct', 2)).toBe('warn');
    expect(severityOf('lossPct', 5)).toBe('bad');
    expect(severityOf('jitterMs', 30)).toBe('warn');
    expect(severityOf('jitterMs', 50)).toBe('bad');
    expect(severityOf('audioConcealedPct', 3)).toBe('warn');
    expect(severityOf('audioConcealedPct', 8)).toBe('bad');
  });

  it('quadros por segundo da câmera pedem atenção abaixo de 20', () => {
    // Aqui pouco é que é ruim: o limite corre ao contrário dos outros.
    expect(severityOf('camFps', 19)).toBe('warn');
    expect(severityOf('camFps', 20)).toBe('ok');
  });

  it('sem leitura, não há o que julgar', () => {
    expect(severityOf('rttMs', null)).toBeNull();
  });
});
