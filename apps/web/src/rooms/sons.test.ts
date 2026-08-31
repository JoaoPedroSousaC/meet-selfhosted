import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tocarEntrada, tocarSaida } from './sons';

type Osc = { frequency: { value: number }; connect: () => void; start: () => void; stop: () => void };

const osciladores: Osc[] = [];
const ganhos: Array<{ gain: Record<string, unknown> }> = [];
const contexto = {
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
    osciladores.push(o);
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
    ganhos.push(g);
    return g;
  }),
};

beforeEach(() => {
  osciladores.length = 0;
  ganhos.length = 0;
  contexto.state = 'running';
  contexto.resume.mockReset();
  vi.stubGlobal('AudioContext', vi.fn(() => contexto));
});

describe('sons de entrada e saída', () => {
  it('a entrada sobe de tom', () => {
    tocarEntrada();
    const notas = osciladores.map((o) => o.frequency.value);
    expect(notas).toHaveLength(2);
    expect(notas[1]).toBeGreaterThan(notas[0] ?? 0);
  });

  it('a saída desce de tom', () => {
    tocarSaida();
    const notas = osciladores.map((o) => o.frequency.value);
    expect(notas).toHaveLength(2);
    expect(notas[1]).toBeLessThan(notas[0] ?? 0);
  });

  it('destrava o áudio quando o navegador o suspendeu', () => {
    // Política de autoplay: o contexto nasce suspenso até haver um gesto.
    contexto.state = 'suspended';
    tocarEntrada();
    expect(contexto.resume).toHaveBeenCalled();
  });

  it('não quebra onde não existe Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(() => tocarEntrada()).not.toThrow();
    expect(() => tocarSaida()).not.toThrow();
  });
});
