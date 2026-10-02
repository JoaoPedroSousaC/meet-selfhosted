import { describe, expect, it } from 'vitest';
import { emptySample } from '@meet/shared';
import type { SampleView } from './api';
import {
  clientLabel,
  formatAgo,
  formatDuration,
  formatHourMinute,
  formatKbps,
  formatMs,
  formatPercent,
  summarizeSamples,
} from './format';

function sample(over: Partial<SampleView>): SampleView {
  const { id: _id, ...blank } = emptySample('x', '2026-10-01T15:00:00.000Z');
  return { ...blank, ...over };
}

describe('formatação', () => {
  it('mostra travessão para o que o navegador não informou', () => {
    expect([formatMs(null), formatPercent(null), formatKbps(null)]).toEqual(['—', '—', '—']);
  });

  it('formata latência, perda e banda', () => {
    expect(formatMs(42)).toBe('42 ms');
    expect(formatPercent(1.3)).toBe('1,3%');
    expect(formatPercent(0)).toBe('0%');
    expect(formatKbps(820)).toBe('820 kbps');
    expect(formatKbps(2200)).toBe('2,2 Mbps');
  });

  it('diz há quanto tempo foi o último reporte', () => {
    const now = Date.parse('2026-10-01T15:00:40.000Z');
    expect(formatAgo('2026-10-01T15:00:00.000Z', now)).toBe('40 s');
    expect(formatAgo('2026-10-01T14:57:00.000Z', now)).toBe('3 min');
    expect(formatAgo(null, now)).toBeNull();
  });

  it('formata durações curtas e longas', () => {
    expect(formatDuration(12_400)).toBe('12 s');
    expect(formatDuration(300)).toBe('menos de 1 s');
    expect(formatDuration(3 * 60_000 + 10_000)).toBe('3 min');
    expect(formatDuration(65 * 60_000)).toBe('1 h 5 min');
    expect(formatDuration(2 * 3_600_000)).toBe('2 h');
  });

  it('formata hora e minuto', () => {
    expect(formatHourMinute('2026-10-01T14:35:50.000Z')).toBe(
      new Date('2026-10-01T14:35:50.000Z').toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    );
  });

  it('resume o ambiente da pessoa', () => {
    expect(clientLabel({ browser: 'Chrome 126', os: 'macOS', mobile: false })).toBe(
      'Chrome 126 · macOS',
    );
    expect(clientLabel({ browser: null, os: 'Android', mobile: true })).toBe('Android · celular');
    expect(clientLabel(null)).toBeNull();
    expect(clientLabel({})).toBeNull();
  });
});

describe('summarizeSamples', () => {
  it('sem leituras, não inventa número', () => {
    expect(summarizeSamples([])).toEqual({
      worstRttMs: null,
      freezeCount: 0,
      freezeMs: 0,
      cpuLimitedPct: null,
      bandwidthLimitedPct: null,
    });
  });

  it('soma travamentos, acha o pior RTT e a fatia de tempo com qualidade limitada', () => {
    const summary = summarizeSamples([
      sample({ rttMs: 40, freezeCount: 1, freezeMs: 500, limitation: 'none' }),
      sample({ rttMs: 310, freezeCount: 2, freezeMs: 1500, limitation: 'cpu' }),
      sample({ rttMs: null, limitation: 'bandwidth' }),
      sample({ rttMs: 55, limitation: 'bandwidth' }),
      // Câmera desligada: não entra na conta da limitação.
      sample({ rttMs: 60, limitation: null }),
    ]);

    expect(summary).toEqual({
      worstRttMs: 310,
      freezeCount: 3,
      freezeMs: 2000,
      cpuLimitedPct: 25,
      bandwidthLimitedPct: 50,
    });
  });
});
