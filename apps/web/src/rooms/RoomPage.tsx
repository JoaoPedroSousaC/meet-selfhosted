import { useCallback, useMemo, useRef, useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { requestToken, requestGuestToken, type RoomConnection } from './api';
import { useAuth } from '../auth/AuthContext';
import { sendJoinFailure } from '../telemetry/api';
import { describeClient } from '../telemetry/clientInfo';
import { describeJoinFailure } from '../telemetry/joinFailure';
import { GuestEntry } from './GuestEntry';
import { buildRoomOptions } from './mediaOptions';
import { PreJoin, type SelectedDevices } from './PreJoin';
import { RoomInner } from './RoomInner';

export function RoomPage(): JSX.Element {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { user, loading: loadingSession } = useAuth();
  const [guestName, setGuestName] = useState<string | null>(null);
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const [devices, setDevices] = useState<SelectedDevices | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joinStartedAt, setJoinStartedAt] = useState<number | null>(null);
  const [connectFailed, setConnectFailed] = useState(false);
  // Cada tentativa é uma sala nova: a chave remonta o LiveKitRoom do zero.
  const [attempt, setAttempt] = useState(0);

  // O LiveKitRoom refaz a conexão quando onError muda de identidade, então os
  // dois handlers são estáveis e leem o resto daqui.
  const connected = useRef(false);
  const attemptInfo = useRef({ token: undefined as string | undefined, startedAt: null as number | null });
  attemptInfo.current = { token: connection?.telemetryToken, startedAt: joinStartedAt };

  const onConnected = useCallback(() => {
    connected.current = true;
  }, []);

  // O mesmo onError serve para a publicação de microfone e câmera falhar com a
  // sala já conectada; isso não é falha de entrada e fica com a sala.
  const onConnectError = useCallback((failure: Error) => {
    if (connected.current) return;
    const { token, startedAt } = attemptInfo.current;
    if (token) {
      void sendJoinFailure(
        token,
        describeJoinFailure(failure, {
          startedAt,
          now: Date.now(),
          online: navigator.onLine,
          client: describeClient(),
        }),
      );
    }
    setConnectFailed(true);
  }, []);

  function retry(): void {
    connected.current = false;
    setConnectFailed(false);
    setJoinStartedAt(Date.now());
    setAttempt((n) => n + 1);
  }

  // O LiveKitRoom guarda `audio`/`video`/`options` nas dependências do efeito
  // que registra o gatilho de publicação (RoomEvent.SignalConnected). Objetos
  // literais inline mudam de identidade a cada render, o efeito se refaz sem
  // parar e a publicação se perde — a SDP sai inteira recvonly. Por isso as
  // props de mídia são booleanos (primitivos, estáveis) e o dispositivo
  // escolhido vai em `options`, memoizado.
  const roomOptions = useMemo(
    () =>
      buildRoomOptions({
        videoDeviceId: devices?.videoDeviceId ?? null,
        audioDeviceId: devices?.audioDeviceId ?? null,
      }),
    [devices?.videoDeviceId, devices?.audioDeviceId],
  );

  /**
   * O convidado pede o token já ao informar o nome, e não depois da pré-sala:
   * assim uma sala inexistente falha na hora, em vez de só depois da pessoa
   * ter escolhido câmera e microfone à toa.
   */
  async function joinAsGuest(name: string): Promise<void> {
    const received = await requestGuestToken(slug, name);
    setGuestName(name);
    setConnection(received);
  }

  async function join(chosen: SelectedDevices): Promise<void> {
    setError(null);
    setJoinStartedAt(Date.now());
    try {
      // O convidado já obteve o token ao se identificar; quem tem conta o pede
      // agora, com a identity vinda da sessão.
      const received = connection ?? (await requestToken(slug));
      setDevices(chosen);
      setConnection(received);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error) {
    return (
      <main className="mx-auto max-w-md p-8">
        <p className="text-red-600">{error}</p>
      </main>
    );
  }

  if (loadingSession) {
    return <p className="p-8 text-slate-500">Carregando…</p>;
  }

  if (!user && guestName === null) {
    return <GuestEntry roomName={slug} onJoin={joinAsGuest} />;
  }

  if (!connection || !devices) {
    // displayName: com a câmera desligada a prévia mostra as iniciais, do
    // mesmo jeito que o mosaico mostra quem entra sem vídeo.
    return (
      <PreJoin
        roomName={slug}
        displayName={user?.name ?? guestName ?? ''}
        onJoin={(d) => void join(d)}
      />
    );
  }

  if (connectFailed) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#202124] p-6">
        <div className="w-full max-w-md text-center">
          <h1 className="mb-3 text-2xl text-[#e8eaed]">Não foi possível conectar à reunião</h1>
          <p className="mb-8 text-sm text-[#9aa0a6]">
            Este aparelho não alcançou o servidor de vídeo. Costuma ser firewall de empresa, VPN ou
            Wi-Fi público bloqueando a conexão. Tente de novo ou use outra rede — o 4G do celular,
            por exemplo.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={retry}
              className="rounded-full bg-[#8ab4f8] px-6 py-3 font-medium text-[#202124] transition hover:bg-[#aecbfa] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              Tentar de novo
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-full border border-[#5f6368] px-6 py-3 font-medium text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
            >
              Voltar ao início
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <LiveKitRoom
      key={attempt}
      token={connection.token}
      serverUrl={connection.wsUrl}
      connect
      options={roomOptions}
      video={devices.videoDeviceId !== null}
      audio={devices.audioDeviceId !== null}
      onConnected={onConnected}
      onError={onConnectError}
      // Sem handler de desconexão que derrube a sala: o LiveKit reconecta
      // sozinho, e jogar o usuário de volta para a pré-sala a cada queda
      // transitória destruiria a sessão no meio de uma reconexão normal.
      //
      // 100dvh e não 100vh: no celular a barra do navegador entra na conta de
      // vh, e o rodapé com os controles nascia abaixo da dobra.
      className="flex h-[100dvh] flex-col overflow-hidden bg-[#202124]"
    >
      <RoomInner
        slug={slug}
        onLeave={() => navigate('/')}
        telemetryToken={connection.telemetryToken}
        joinStartedAt={joinStartedAt}
      />

      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
