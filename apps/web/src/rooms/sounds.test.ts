import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playJoinSound, playLeaveSound, playTestSound } from './sounds';

type Osc = {
  frequency: { value: number };
  connect: () => void;
  start: () => void;
  stop: () => void;
};

const oscillators: Osc[] = [];
const gains: Array<{ gain: Record<string, unknown>; connect: ReturnType<typeof vi.fn> }> = [];
// O caminho até a saída escolhida: Web Audio vira stream, e o stream toca num
// <audio> que sabe escolher alto-falante.
const route = { stream: { id: 'rota' }, disconnect: vi.fn() };
const element = {
  srcObject: null as unknown,
  setSinkId: vi.fn(),
  play: vi.fn(),
  pause: vi.fn(),
};
const context = {
  state: 'running' as string,
  currentTime: 0,
  destination: { id: 'saida-padrao' },
  resume: vi.fn(),
  createMediaStreamDestination: vi.fn(() => route),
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
  route.disconnect.mockReset();
  element.srcObject = null;
  element.setSinkId.mockReset().mockResolvedValue(undefined);
  element.play.mockReset().mockResolvedValue(undefined);
  element.pause.mockReset();
  vi.stubGlobal(
    'Audio',
    vi.fn(() => element),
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

describe('som de teste da saída', () => {
  it('toca no alto-falante escolhido, e não na saída padrão', async () => {
    await playTestSound('fone-bluetooth');

    expect(element.setSinkId).toHaveBeenCalledWith('fone-bluetooth');
    expect(element.srcObject).toBe(route.stream);
    expect(element.play).toHaveBeenCalled();
    expect(oscillators.length).toBeGreaterThan(0);
    for (const g of gains) expect(g.connect).toHaveBeenCalledWith(route);
  });

  it('não soa como alguém entrando nem saindo', async () => {
    await playTestSound('fone-bluetooth');
    const notes = oscillators.map((o) => o.frequency.value);
    expect(new Set(notes).size).toBe(1);
  });

  it('na saída padrão toca direto, sem desvio', async () => {
    await playTestSound('default');

    expect(element.setSinkId).not.toHaveBeenCalled();
    expect(oscillators.length).toBeGreaterThan(0);
    for (const g of gains) expect(g.connect).toHaveBeenCalledWith(context.destination);
  });

  it('fica em silêncio quando o aparelho escolhido não responde', async () => {
    element.setSinkId.mockRejectedValue(new Error('NotFoundError'));

    await expect(playTestSound('fone-desconectado')).resolves.toBeUndefined();
    expect(oscillators).toHaveLength(0);
  });

  it('não quebra onde não existe Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    await expect(playTestSound('fone-bluetooth')).resolves.toBeUndefined();
  });
});
