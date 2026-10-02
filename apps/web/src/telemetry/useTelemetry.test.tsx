import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectorSink } from './collector';
import { useTelemetry } from './useTelemetry';

const room = {
  state: 'connected',
  localParticipant: { sid: 'PA_1' },
  getSid: vi.fn().mockResolvedValue('RM_1'),
};

vi.mock('@livekit/components-react', () => ({
  useRoomContext: () => room,
}));

// O coletor tem os seus próprios testes; aqui ele só entrega o destino.
const stop = vi.fn();
let sink: CollectorSink | null = null;
let joinStartedAtSeen: number | null | undefined;
vi.mock('./collector', () => ({
  startCollector: (_room: unknown, s: CollectorSink, options: { joinStartedAt: number | null }) => {
    sink = s;
    joinStartedAtSeen = options.joinStartedAt;
    return stop;
  },
}));

const fetchMock = vi.fn();

const anEvent = {
  id: '5b0e2c0e-6d3c-4d4e-9f0a-0d7c2f1f5a11',
  type: 'reconnecting' as const,
  at: '2026-10-01T15:00:00.000Z',
  data: {},
};

beforeEach(() => {
  sink = null;
  joinStartedAtSeen = undefined;
  stop.mockReset();
  room.state = 'connected';
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 204 });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

/** Deixa as promessas pendentes resolverem. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('useTelemetry', () => {
  it('sem token, não coleta nem envia nada', () => {
    // É o caso do admin em observação silenciosa e de uma API antiga.
    renderHook(() => useTelemetry(undefined, null));
    expect(sink).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('envia o que foi coletado com o token e os ids da sala e do participante', async () => {
    renderHook(() => useTelemetry('tok', 123));
    expect(joinStartedAtSeen).toBe(123);

    sink?.pushEvent(anEvent);
    await sink?.tick();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/telemetry');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok');
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body['roomSid']).toBe('RM_1');
    expect(body['participantSid']).toBe('PA_1');
    expect(body['events']).toEqual([anEvent]);
    expect(Number.isNaN(Date.parse(body['sentAt'] as string))).toBe(false);
  });

  it('não envia enquanto não sabe em que sala está', async () => {
    room.state = 'connecting';
    renderHook(() => useTelemetry('tok', null));

    sink?.pushEvent(anEvent);
    await sink?.tick();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('manda assim que a sala conecta, sem esperar por ter tentado antes', async () => {
    room.state = 'connecting';
    renderHook(() => useTelemetry('tok', null));
    sink?.pushEvent(anEvent);
    await sink?.tick();
    expect(fetchMock).not.toHaveBeenCalled();

    room.state = 'connected';
    await sink?.tick();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ao sair, para o coletor e manda o que sobrou com keepalive', async () => {
    const { unmount } = renderHook(() => useTelemetry('tok', null));
    await settle();
    sink?.pushEvent(anEvent);

    unmount();
    await settle();

    expect(stop).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.keepalive).toBe(true);
  });

  it('manda o que sobrou quando a página é fechada', async () => {
    renderHook(() => useTelemetry('tok', null));
    await settle();
    sink?.pushEvent(anEvent);

    window.dispatchEvent(new Event('pagehide'));
    await settle();

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.keepalive).toBe(true);
  });
});
