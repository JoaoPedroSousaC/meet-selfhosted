import {
  ConnectionState,
  DisconnectReason,
  RoomEvent,
  Track,
  type ConnectionQuality,
  type LocalTrackPublication,
  type Participant,
  type Room,
  type RoomEventCallbacks,
  type TrackPublication,
} from 'livekit-client';
import {
  TELEMETRY_QUALITIES,
  TELEMETRY_SAMPLE_INTERVAL_MS,
  type TelemetryDeviceKind,
  type TelemetryEvent,
  type TelemetryEventType,
  type TelemetryPath,
  type TelemetryQuality,
  type TelemetrySample,
  type TelemetryValue,
} from '@meet/shared';
import { describeClient } from './clientInfo';
import { drainMediaErrors } from './pendingErrors';
import { takeSnapshot } from './snapshot';
import { computePath, computeSample, type Snapshot } from './stats';

/** Para onde vai o que é coletado. A TelemetryQueue é uma. */
export type CollectorSink = {
  pushEvent: (event: TelemetryEvent) => void;
  pushSample: (sample: TelemetrySample) => void;
  /** Envio periódico (respeita a espera depois de falha). */
  tick: () => Promise<void>;
  /** Envio imediato. */
  flush: (options?: { keepalive: boolean }) => Promise<void>;
};

export type CollectorOptions = {
  /** `Date.now()` do clique em "Entrar na sala"; nulo se não se sabe. */
  joinStartedAt: number | null;
  intervalMs?: number;
  now?: () => number;
  newId?: () => string;
};

const SOURCE_NAMES: Partial<Record<Track.Source, string>> = {
  [Track.Source.Microphone]: 'microphone',
  [Track.Source.Camera]: 'camera',
  [Track.Source.ScreenShare]: 'screen',
  [Track.Source.ScreenShareAudio]: 'screen_audio',
};

const INPUTS = [
  ['microphone', Track.Source.Microphone],
  ['camera', Track.Source.Camera],
] as const;

type InputKind = (typeof INPUTS)[number][0];

/** O pedaço de NetworkInformation que interessa; ele não está nos tipos do DOM. */
type NetworkInformationLike = EventTarget & { type?: string; effectiveType?: string };

function toQuality(value: unknown): TelemetryQuality | null {
  return TELEMETRY_QUALITIES.find((known) => known === value) ?? null;
}

/**
 * Traduz o que acontece na sala para eventos de telemetria e tira uma amostra
 * numérica por intervalo. Devolve a função que para tudo.
 *
 * Regra da casa: nada aqui pode atrapalhar a reunião. Todo ouvinte passa por
 * `safely`, e a amostragem tem o seu próprio try/catch.
 */
export function startCollector(room: Room, sink: CollectorSink, options: CollectorOptions): () => void {
  const now = options.now ?? ((): number => Date.now());
  const newId = options.newId ?? ((): string => crypto.randomUUID());
  const cleanups: Array<() => void> = [];
  let stopped = false;

  const safely =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A): void => {
      if (stopped) return;
      try {
        fn(...args);
      } catch {
        // Engolido de propósito: telemetria perdida é aceitável, chamada quebrada não.
      }
    };

  const emit = (
    type: TelemetryEventType,
    data: Record<string, TelemetryValue> = {},
    at?: string,
  ): void => {
    sink.pushEvent({ id: newId(), type, at: at ?? new Date(now()).toISOString(), data });
  };

  const subscribe = <E extends keyof RoomEventCallbacks>(
    event: E,
    handler: RoomEventCallbacks[E],
  ): void => {
    room.on(event, handler);
    cleanups.push(() => {
      room.off(event, handler);
    });
  };

  // --- aparelhos ------------------------------------------------------------

  const deviceNames: Record<TelemetryDeviceKind, string | null> = {
    microphone: null,
    camera: null,
    speaker: null,
  };
  const watched = new Map<InputKind, { media: MediaStreamTrack; onEnded: () => void }>();

  const setDevice = (kind: TelemetryDeviceKind, name: string | null | undefined): void => {
    if (!name || name === deviceNames[kind]) return;
    emit('device_changed', { kind, from: deviceNames[kind], to: name });
    deviceNames[kind] = name;
  };

  /**
   * Microfone e câmera: o nome vem do próprio MediaStreamTrack em uso. É mais
   * fiel que cruzar deviceId com a lista de aparelhos — com o aparelho
   * "padrão" o id não muda quando o sistema troca o padrão, mas o rótulo muda.
   */
  const syncInput = (kind: InputKind, source: Track.Source): void => {
    const media = room.localParticipant.getTrackPublication(source)?.track?.mediaStreamTrack;
    if (!media) return;
    setDevice(kind, media.label);

    const current = watched.get(kind);
    if (current?.media === media) return;
    current?.media.removeEventListener('ended', current.onEnded);

    // `ended` só dispara quando a fonte acaba sozinha — aparelho removido ou
    // permissão revogada —, não quando o código para a faixa (mute da câmera).
    const onEnded = safely(() => {
      emit('device_lost', { kind, name: media.label || null });
      deviceNames[kind] = null;
    });
    media.addEventListener('ended', onEnded);
    watched.set(kind, { media, onEnded });
  };

  const syncSpeaker = async (): Promise<void> => {
    try {
      const outputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (device) => device.kind === 'audiooutput',
      );
      if (stopped) return;
      const id = room.getActiveDevice('audiooutput') || 'default';
      setDevice('speaker', (outputs.find((d) => d.deviceId === id) ?? outputs[0])?.label);
    } catch {
      // Safari e Firefox não listam saída de som: o campo fica vazio.
    }
  };

  const syncDevices = (): void => {
    for (const [kind, source] of INPUTS) syncInput(kind, source);
    void syncSpeaker();
  };

  cleanups.push(() => {
    for (const { media, onEnded } of watched.values()) media.removeEventListener('ended', onEnded);
    watched.clear();
  });

  // --- conexão --------------------------------------------------------------

  let reconnectingSince: number | null = null;

  const onReconnecting = safely(() => {
    // Sinalização e mídia avisam em separado da mesma queda.
    if (reconnectingSince !== null) return;
    reconnectingSince = now();
    emit('reconnecting');
  });

  subscribe(RoomEvent.SignalReconnecting, onReconnecting);
  subscribe(RoomEvent.Reconnecting, onReconnecting);
  subscribe(
    RoomEvent.Reconnected,
    safely(() => {
      emit('reconnected', {
        durationMs: reconnectingSince === null ? null : now() - reconnectingSince,
      });
      reconnectingSince = null;
      // Voltou: o que ficou na fila durante a queda vai agora.
      void sink.flush();
    }),
  );
  subscribe(
    RoomEvent.Disconnected,
    safely((reason?: DisconnectReason) => {
      emit('disconnected', {
        reason: reason === undefined ? null : (DisconnectReason[reason] ?? String(reason)),
      });
      void sink.flush({ keepalive: true });
    }),
  );
  subscribe(
    RoomEvent.ConnectionQualityChanged,
    safely((quality: ConnectionQuality, participant: Participant) => {
      if (participant.isLocal) emit('quality_changed', { quality });
    }),
  );

  const onOffline = safely(() => emit('network_offline'));
  const onOnline = safely(() => {
    emit('network_online');
    void sink.flush();
  });
  window.addEventListener('offline', onOffline);
  window.addEventListener('online', onOnline);
  cleanups.push(() => {
    window.removeEventListener('offline', onOffline);
    window.removeEventListener('online', onOnline);
  });

  // Tela fora de vista: no celular é trocar de app ou bloquear a tela, e o
  // navegador congela a aba em seguida. Sem este aviso, o silêncio que vem
  // depois é indistinguível de uma queda.
  const onVisibility = safely(() => {
    if (document.visibilityState === 'hidden') {
      emit('page_hidden');
      void sink.flush({ keepalive: true });
    } else {
      emit('page_visible');
      void sink.flush();
    }
  });
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

  // Troca de rede (Wi-Fi ↔ celular, rede mais lenta): muita "queda" é isso.
  // Só Chrome e Edge expõem navigator.connection, e no desktop o tipo vem
  // vazio — sobra a classe de velocidade.
  const connection = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (connection) {
    const read = (): { type: string | null; speed: string | null } => ({
      type: connection.type ?? null,
      speed: connection.effectiveType ?? null,
    });
    let network = read();
    const onNetworkChange = safely(() => {
      const next = read();
      // O evento também dispara quando só o RTT estimado muda; isso não é troca.
      if (next.type === network.type && next.speed === network.speed) return;
      emit('network_changed', {
        fromType: network.type,
        toType: next.type,
        fromSpeed: network.speed,
        toSpeed: next.speed,
      });
      network = next;
    });
    connection.addEventListener('change', onNetworkChange);
    cleanups.push(() => connection.removeEventListener('change', onNetworkChange));
  }

  // --- mídia ----------------------------------------------------------------

  const toggled = (publication: TrackPublication, on: boolean): void => {
    const source = SOURCE_NAMES[publication.source];
    if (source) emit('track_toggled', { source, on });
  };

  subscribe(
    RoomEvent.TrackMuted,
    safely((publication: TrackPublication, participant: Participant) => {
      if (participant.isLocal) toggled(publication, false);
    }),
  );
  subscribe(
    RoomEvent.TrackUnmuted,
    safely((publication: TrackPublication, participant: Participant) => {
      if (!participant.isLocal) return;
      toggled(publication, true);
      // Religar a câmera cria uma faixa nova — pode ser de outro aparelho.
      syncDevices();
    }),
  );
  subscribe(
    RoomEvent.LocalTrackPublished,
    safely((publication: LocalTrackPublication) => {
      toggled(publication, !publication.isMuted);
      syncDevices();
    }),
  );
  subscribe(
    RoomEvent.LocalTrackUnpublished,
    safely((publication: LocalTrackPublication) => toggled(publication, false)),
  );
  subscribe(RoomEvent.ActiveDeviceChanged, safely(syncDevices));
  subscribe(RoomEvent.MediaDevicesChanged, safely(syncDevices));
  subscribe(
    RoomEvent.MediaDevicesError,
    safely((error: Error, kind?: MediaDeviceKind) => {
      emit('media_error', {
        kind: kind === 'videoinput' ? 'camera' : kind === 'audioinput' ? 'microphone' : null,
        error: error.name,
        message: error.message.slice(0, 200),
      });
    }),
  );

  // --- amostragem -----------------------------------------------------------

  let previous: Snapshot | null = null;
  let path: TelemetryPath | null = null;

  const sampleNow = async (): Promise<void> => {
    // Antes de conectar não há o que medir: a amostra sairia vazia.
    if (stopped || room.state !== ConnectionState.Connected) return;
    try {
      const snapshot = await takeSnapshot(room, now());
      if (stopped) return;

      sink.pushSample(
        computeSample(previous, snapshot, newId(), toQuality(room.localParticipant.connectionQuality)),
      );
      previous = snapshot;

      const current = computePath(snapshot);
      if (current && current !== path) {
        emit('path_changed', { from: path, to: current });
        path = current;
      }

      // Rede de segurança: pega qualquer troca de aparelho cujo aviso se perdeu.
      syncDevices();
      // A amostra acabou de entrar: mandar agora mantém o painel a no máximo um
      // intervalo de distância da realidade.
      void sink.tick();
    } catch {
      // A telemetria nunca derruba a chamada.
    }
  };

  const timer = setInterval(() => {
    void sampleNow();
  }, options.intervalMs ?? TELEMETRY_SAMPLE_INTERVAL_MS);
  cleanups.push(() => clearInterval(timer));

  // --- início ---------------------------------------------------------------

  let announced = false;
  const announce = safely(() => {
    if (announced) return;
    announced = true;
    emit('client_info', {
      ...describeClient(),
      connectMs: options.joinStartedAt === null ? null : Math.max(0, now() - options.joinStartedAt),
    });
    // Os erros da pré-sala só saem daqui com a conexão feita: um coletor
    // desmontado antes disso (o StrictMode faz isso em desenvolvimento) não
    // os leva para uma fila que vai ser descartada.
    for (const pending of drainMediaErrors()) {
      emit('media_error', { kind: pending.kind, error: pending.error, message: null }, pending.at);
    }
    syncDevices();
    // Manda já: esperar a primeira amostra deixava a pessoa 10 s sem aparecer.
    void sink.flush();
  });
  subscribe(RoomEvent.Connected, announce);
  // A conexão pode ter ficado pronta antes de o coletor começar.
  if (room.state === ConnectionState.Connected) announce();

  return () => {
    stopped = true;
    for (const cleanup of cleanups) cleanup();
  };
}
