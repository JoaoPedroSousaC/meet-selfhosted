import { useMemo, useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { requestToken, requestGuestToken, type RoomConnection } from './api';
import { useAuth } from '../auth/AuthContext';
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

  return (
    <LiveKitRoom
      token={connection.token}
      serverUrl={connection.wsUrl}
      connect
      options={roomOptions}
      video={devices.videoDeviceId !== null}
      audio={devices.audioDeviceId !== null}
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
