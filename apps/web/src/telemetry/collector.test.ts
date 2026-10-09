import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DisconnectReason, RoomEvent, Track, type Room } from 'livekit-client';
import type { TelemetryEvent, TelemetrySample, TelemetryValue } from '@meet/shared';
import { startCollector, type CollectorSink } from './collector';
import { drainMediaErrors, reportMediaError } from './pendingErrors';
import type { StatEntry } from './stats';

class FakeMediaTrack extends EventTarget {
  constructor(readonly label: string) {
    super();
  }
}

type Handler = (...args: unknown[]) => void;

type FakePublication = {
  source: Track.Source;
  kind: string;
  isMuted: boolean;
  track: { mediaStreamTrack: FakeMediaTrack; getRTCStatsReport: () => Promise<Map<string, StatEntry>> };
};

function fakeRoom() {
  const handlers = new Map<string, Set<Handler>>();
  const publications = new Map<Track.Source, FakePublication>();

  const room = {
    state: 'connected',
    remoteParticipants: new Map<string, { getTrackPublications: () => FakePublication[] }>(),
    localParticipant: {
      isLocal: true,
      connectionQuality: 'good',
      getTrackPublication: (source: Track.Source) => publications.get(source),
      getTrackPublications: (): FakePublication[] => [...publications.values()],
    },
    getActiveDevice: (): string | undefined => undefined,
    on(event: string, handler: Handler) {
      const set = handlers.get(event) ?? new Set<Handler>();
      set.add(handler);
      handlers.set(event, set);
      return room;
    },
    off(event: string, handler: Handler) {
      handlers.get(event)?.delete(handler);
      return room;
    },
    emit(event: string, ...args: unknown[]): void {
      handlers.get(event)?.forEach((handler) => handler(...args));
    },
    listenerCount(): number {
      return [...handlers.values()].reduce((total, set) => total + set.size, 0);
    },
    /** Publica (ou troca) a faixa de uma fonte; devolve o MediaStreamTrack falso. */
    publish(source: Track.Source, label: string, stats: StatEntry[] = []): FakeMediaTrack {
      const media = new FakeMediaTrack(label);
      publications.set(source, {
        source,
        kind: source === Track.Source.Microphone ? 'audio' : 'video',
        isMuted: false,
        track: {
          mediaStreamTrack: media,
          getRTCStatsReport: () => Promise.resolve(new Map(stats.map((s) => [s.id, s]))),
        },
      });
      return media;
    },
  };
  return room;
}

function fakeSink() {
  const events: TelemetryEvent[] = [];
  const samples: TelemetrySample[] = [];
  return {
    events,
    samples,
    pushEvent: (event: TelemetryEvent): void => {
      events.push(event);
    },
    pushSample: (sample: TelemetrySample): void => {
      samples.push(sample);
    },
    tick: vi.fn().mockResolvedValue(undefined),
    flush: vi.fn().mockResolvedValue(undefined),
  };
}

type Sink = ReturnType<typeof fakeSink>;

function dataOf(sink: Sink, type: string): Array<Record<string, TelemetryValue>> {
  return sink.events.filter((e) => e.type === type).map((e) => e.data);
}

function start(
  room: ReturnType<typeof fakeRoom>,
  sink: CollectorSink,
  joinStartedAt: number | null = null,
): () => void {
  let n = 0;
  return startCollector(room as unknown as Room, sink, {
    joinStartedAt,
    newId: () => `id-${(n += 1)}`,
  });
}

/** Deixa as promessas pendentes (enumeração de aparelhos) resolverem. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-01T15:00:00.000Z'));
  drainMediaErrors();
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      enumerateDevices: vi
        .fn()
        .mockResolvedValue([{ kind: 'audiooutput', deviceId: 'default', label: 'Alto-falantes' }]),
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('startCollector', () => {
  it('registra o ambiente ao conectar, com o tempo que levou para entrar', () => {
    const sink = fakeSink();
    start(fakeRoom(), sink, Date.now() - 1200);

    const [info] = dataOf(sink, 'client_info');
    expect(info?.['connectMs']).toBe(1200);
    expect(info).toHaveProperty('browser');
    expect(info).toHaveProperty('os');
  });

  it('espera a conexão para registrar o ambiente, e registra uma vez só', () => {
    const room = fakeRoom();
    room.state = 'connecting';
    const sink = fakeSink();
    start(room, sink);
    expect(dataOf(sink, 'client_info')).toHaveLength(0);

    room.emit(RoomEvent.Connected);
    room.emit(RoomEvent.Connected);
    expect(dataOf(sink, 'client_info')).toHaveLength(1);
  });

  it('envia assim que conecta, sem esperar a primeira amostra', () => {
    const room = fakeRoom();
    room.state = 'connecting';
    const sink = fakeSink();
    start(room, sink);
    expect(sink.flush).not.toHaveBeenCalled();

    room.emit(RoomEvent.Connected);
    expect(sink.flush).toHaveBeenCalledTimes(1);
  });

  it('não tira amostra antes de conectar', async () => {
    // Antes da conexão não há o que medir: a amostra sairia vazia e com um
    // horário anterior à entrada.
    const room = fakeRoom();
    room.state = 'connecting';
    const sink = fakeSink();
    start(room, sink);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(sink.samples).toHaveLength(0);

    room.state = 'connected';
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sink.samples).toHaveLength(1);
  });

  it('entrega os erros da pré-sala só quando conecta', () => {
    // Montado e desmontado antes de conectar (o StrictMode faz isso em
    // desenvolvimento), o coletor não pode levar os erros consigo.
    reportMediaError('camera', Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    const room = fakeRoom();
    room.state = 'connecting';

    const first = fakeSink();
    start(room, first)();
    expect(dataOf(first, 'media_error')).toHaveLength(0);

    const second = fakeSink();
    start(room, second);
    room.emit(RoomEvent.Connected);
    expect(dataOf(second, 'media_error')).toHaveLength(1);
  });

  it('registra a mudança de qualidade só da própria pessoa', () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    room.emit(RoomEvent.ConnectionQualityChanged, 'poor', room.localParticipant);
    room.emit(RoomEvent.ConnectionQualityChanged, 'lost', { isLocal: false });

    expect(dataOf(sink, 'quality_changed')).toEqual([{ quality: 'poor' }]);
  });

  it('registra a queda uma vez e a volta com a duração', () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    // O LiveKit pode avisar duas vezes da mesma queda: sinalização e mídia.
    room.emit(RoomEvent.SignalReconnecting);
    room.emit(RoomEvent.Reconnecting);
    vi.advanceTimersByTime(8000);
    room.emit(RoomEvent.Reconnected);

    expect(dataOf(sink, 'reconnecting')).toHaveLength(1);
    expect(dataOf(sink, 'reconnected')).toEqual([{ durationMs: 8000 }]);
    // Voltou: manda agora o que ficou na fila durante a queda.
    expect(sink.flush).toHaveBeenCalled();
  });

  it('registra o microfone em uso e a troca, com o nome de antes e o de depois', () => {
    const room = fakeRoom();
    room.publish(Track.Source.Microphone, 'c3po');
    const sink = fakeSink();
    start(room, sink);

    expect(dataOf(sink, 'device_changed')).toEqual([{ kind: 'microphone', from: null, to: 'c3po' }]);

    room.publish(Track.Source.Microphone, 'xpto');
    room.emit(RoomEvent.ActiveDeviceChanged, 'audioinput', 'outro-id');
    // O mesmo aviso de novo não gera troca que não houve.
    room.emit(RoomEvent.ActiveDeviceChanged, 'audioinput', 'outro-id');

    expect(dataOf(sink, 'device_changed')).toEqual([
      { kind: 'microphone', from: null, to: 'c3po' },
      { kind: 'microphone', from: 'c3po', to: 'xpto' },
    ]);
  });

  it('registra a câmera quando ela é ligada depois de entrar', () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    room.publish(Track.Source.Camera, 'FaceTime HD');
    room.emit(RoomEvent.LocalTrackPublished, { source: Track.Source.Camera, isMuted: false });

    expect(dataOf(sink, 'device_changed')).toEqual([
      { kind: 'camera', from: null, to: 'FaceTime HD' },
    ]);
    expect(dataOf(sink, 'track_toggled')).toEqual([{ source: 'camera', on: true }]);
  });

  it('registra a saída de som', async () => {
    const sink = fakeSink();
    start(fakeRoom(), sink);
    await settle();

    expect(dataOf(sink, 'device_changed')).toEqual([
      { kind: 'speaker', from: null, to: 'Alto-falantes' },
    ]);
  });

  it('registra o aparelho removido', () => {
    const room = fakeRoom();
    const media = room.publish(Track.Source.Microphone, 'c3po');
    const sink = fakeSink();
    start(room, sink);

    // O navegador encerra a faixa quando o aparelho some (cabo, bluetooth).
    media.dispatchEvent(new Event('ended'));

    expect(dataOf(sink, 'device_lost')).toEqual([{ kind: 'microphone', name: 'c3po' }]);
  });

  it('depois de remover, o aparelho que assumir entra como troca vinda de nenhum', () => {
    const room = fakeRoom();
    const media = room.publish(Track.Source.Microphone, 'c3po');
    const sink = fakeSink();
    start(room, sink);
    media.dispatchEvent(new Event('ended'));

    room.publish(Track.Source.Microphone, 'Microfone interno');
    room.emit(RoomEvent.MediaDevicesChanged);

    expect(dataOf(sink, 'device_changed').at(-1)).toEqual({
      kind: 'microphone',
      from: null,
      to: 'Microfone interno',
    });
  });

  it('registra o erro ao abrir câmera ou microfone', () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    const busy = Object.assign(new Error('Could not start video source'), {
      name: 'NotReadableError',
    });
    room.emit(RoomEvent.MediaDevicesError, busy, 'videoinput');

    expect(dataOf(sink, 'media_error')).toEqual([
      { kind: 'camera', error: 'NotReadableError', message: 'Could not start video source' },
    ]);
  });

  it('manda os erros que aconteceram na pré-sala, com a hora em que aconteceram', () => {
    reportMediaError('camera', Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    vi.advanceTimersByTime(30_000);
    const sink = fakeSink();
    start(fakeRoom(), sink);

    const [error] = sink.events.filter((e) => e.type === 'media_error');
    expect(error?.data).toEqual({ kind: 'camera', error: 'NotAllowedError', message: null });
    expect(error?.at).toBe('2026-10-01T15:00:00.000Z');
  });

  it('registra microfone e câmera ligando e desligando — só os da própria pessoa', () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    room.emit(RoomEvent.TrackMuted, { source: Track.Source.Microphone }, room.localParticipant);
    room.emit(RoomEvent.TrackUnmuted, { source: Track.Source.Microphone }, room.localParticipant);
    room.emit(RoomEvent.TrackMuted, { source: Track.Source.Camera }, { isLocal: false });
    room.emit(RoomEvent.LocalTrackUnpublished, { source: Track.Source.ScreenShare });

    expect(dataOf(sink, 'track_toggled')).toEqual([
      { source: 'microphone', on: false },
      { source: 'microphone', on: true },
      { source: 'screen', on: false },
    ]);
  });

  it('registra a troca de rede, mas não as variações de latência da mesma rede', () => {
    const connection = Object.assign(new EventTarget(), {
      type: 'wifi' as string | undefined,
      effectiveType: '4g' as string | undefined,
    });
    Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });
    const sink = fakeSink();
    const stop = start(fakeRoom(), sink);

    // O Chrome dispara "change" também quando só o RTT estimado muda.
    connection.dispatchEvent(new Event('change'));
    connection.type = 'cellular';
    connection.effectiveType = '3g';
    connection.dispatchEvent(new Event('change'));

    expect(dataOf(sink, 'network_changed')).toEqual([
      { fromType: 'wifi', toType: 'cellular', fromSpeed: '4g', toSpeed: '3g' },
    ]);

    stop();
    connection.type = 'ethernet';
    connection.dispatchEvent(new Event('change'));
    expect(dataOf(sink, 'network_changed')).toHaveLength(1);
    Reflect.deleteProperty(navigator, 'connection');
  });

  it('registra o navegador ficando sem rede e voltando', () => {
    const sink = fakeSink();
    start(fakeRoom(), sink);

    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));

    expect(sink.events.map((e) => e.type).filter((t) => t.startsWith('network_'))).toEqual([
      'network_offline',
      'network_online',
    ]);
    expect(sink.flush).toHaveBeenCalled();
  });

  it('registra a tela saindo de vista e voltando, e envia na hora ao sair', () => {
    const sink = fakeSink();
    start(fakeRoom(), sink);
    let visibility: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });
    sink.flush.mockClear();

    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));

    // No celular o navegador congela a aba logo depois: o que não sair agora
    // só sai quando a pessoa voltar — se voltar.
    expect(sink.flush).toHaveBeenCalledWith({ keepalive: true });

    visibility = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));

    expect(sink.events.map((e) => e.type).filter((t) => t.startsWith('page_'))).toEqual([
      'page_hidden',
      'page_visible',
    ]);
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('registra a saída com o motivo e envia na hora', () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    room.emit(RoomEvent.Disconnected, DisconnectReason.CLIENT_INITIATED);

    expect(dataOf(sink, 'disconnected')).toEqual([{ reason: 'CLIENT_INITIATED' }]);
    expect(sink.flush).toHaveBeenCalledWith({ keepalive: true });
  });

  it('tira uma amostra a cada 10 s, registra o caminho da mídia e dispara o envio', async () => {
    const room = fakeRoom();
    room.publish(Track.Source.Microphone, 'c3po', [
      { id: 'OA', type: 'outbound-rtp', kind: 'audio', bytesSent: 10_000 },
      {
        id: 'CP1',
        type: 'candidate-pair',
        nominated: true,
        state: 'succeeded',
        currentRoundTripTime: 0.042,
        localCandidateId: 'LC1',
      },
      { id: 'LC1', type: 'local-candidate', candidateType: 'host', protocol: 'udp' },
    ]);
    const sink = fakeSink();
    start(room, sink);

    await vi.advanceTimersByTimeAsync(10_000);

    expect(sink.samples).toHaveLength(1);
    expect(sink.samples[0]).toMatchObject({ quality: 'good', rttMs: 42, sendKbps: null });
    expect(dataOf(sink, 'path_changed')).toEqual([{ from: null, to: 'udp' }]);
    expect(sink.tick).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(10_000);

    expect(sink.samples).toHaveLength(2);
    // Segunda leitura: já dá para calcular taxa (os bytes não mudaram: zero).
    expect(sink.samples[1]?.sendKbps).toBe(0);
    // O caminho não mudou: não repete o evento.
    expect(dataOf(sink, 'path_changed')).toHaveLength(1);
  });

  it('um erro na coleta nunca escapa para a chamada', async () => {
    const room = fakeRoom();
    const sink = fakeSink();
    start(room, sink);

    room.localParticipant.getTrackPublications = () => {
      throw new Error('boom');
    };
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sink.samples).toHaveLength(0);

    sink.pushEvent = () => {
      throw new Error('boom');
    };
    expect(() => room.emit(RoomEvent.Reconnecting)).not.toThrow();
  });

  it('ao parar, solta todos os ouvintes e para de amostrar', async () => {
    const room = fakeRoom();
    const media = room.publish(Track.Source.Microphone, 'c3po');
    const sink = fakeSink();
    const stop = start(room, sink);
    const before = sink.events.length;

    stop();

    expect(room.listenerCount()).toBe(0);
    room.emit(RoomEvent.Reconnecting);
    media.dispatchEvent(new Event('ended'));
    window.dispatchEvent(new Event('offline'));
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(30_000);

    expect(sink.events).toHaveLength(before);
    expect(sink.samples).toHaveLength(0);
  });
});
