import { describe, expect, it } from 'vitest';
import { TELEMETRY_EVENT_TYPES, emptySample } from './telemetry';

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
