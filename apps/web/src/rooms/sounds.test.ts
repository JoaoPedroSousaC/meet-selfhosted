import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playJoinSound, playLeaveSound } from './sounds';

type Osc = {
  frequency: { value: number };
  connect: () => void;
  start: () => void;
  stop: () => void;
};

const oscillators: Osc[] = [];
const gains: Array<{ gain: Record<string, unknown> }> = [];
const context = {
  state: 'running' as string,
  currentTime: 0,
  destination: {},
  resume: vi.fn(),
  createOscillator: vi.fn(() => {
    const o: Osc = {
      frequency: { value: 0 },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    oscillators.push(o);
    return o;
  }),
  createGain: vi.fn(() => {
    const g = {
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
    gains.push(g);
    return g;
  }),
};

beforeEach(() => {
  oscillators.length = 0;
  gains.length = 0;
  context.state = 'running';
  context.resume.mockReset();
  vi.stubGlobal(
    'AudioContext',
    vi.fn(() => context),
  );
});

describe('sons de entrada e saída', () => {
  it('a entrada sobe de tom', () => {
    playJoinSound();
    const notes = oscillators.map((o) => o.frequency.value);
    expect(notes).toHaveLength(2);
    expect(notes[1]).toBeGreaterThan(notes[0] ?? 0);
  });

  it('a saída desce de tom', () => {
    playLeaveSound();
    const notes = oscillators.map((o) => o.frequency.value);
    expect(notes).toHaveLength(2);
    expect(notes[1]).toBeLessThan(notes[0] ?? 0);
  });

  it('destrava o áudio quando o navegador o suspendeu', () => {
    context.state = 'suspended';
    playJoinSound();
    expect(context.resume).toHaveBeenCalled();
  });

  it('não quebra onde não existe Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(() => playJoinSound()).not.toThrow();
    expect(() => playLeaveSound()).not.toThrow();
  });
});
