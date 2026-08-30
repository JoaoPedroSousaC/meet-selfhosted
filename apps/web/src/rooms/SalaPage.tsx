import { useMemo, useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { pedirToken, type ConexaoSala } from './api';
import { PreSala, type DispositivosEscolhidos } from './PreSala';
import { GradeDeVideo } from './GradeDeVideo';
import { BarraDeControles } from './BarraDeControles';
import { Chat } from './Chat';

export function SalaPage(): JSX.Element {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const [conexao, setConexao] = useState<ConexaoSala | null>(null);
  const [dispositivos, setDispositivos] = useState<DispositivosEscolhidos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [chatAberto, setChatAberto] = useState(false);

  // O LiveKitRoom guarda `audio`/`video`/`options` nas dependências do efeito
  // que registra o gatilho de publicação (RoomEvent.SignalConnected). Objetos
  // literais inline mudam de identidade a cada render, o efeito se refaz sem
  // parar e a publicação se perde — a SDP sai inteira recvonly. Por isso as
  // props de mídia são booleanos (primitivos, estáveis) e o dispositivo
  // escolhido vai em `options`, memoizado.
  const opcoesDaSala = useMemo(
    () => ({
      videoCaptureDefaults: dispositivos?.videoDeviceId
        ? { deviceId: dispositivos.videoDeviceId }
        : undefined,
      audioCaptureDefaults: dispositivos?.audioDeviceId
        ? { deviceId: dispositivos.audioDeviceId }
        : undefined,
    }),
    [dispositivos?.videoDeviceId, dispositivos?.audioDeviceId],
  );

  async function entrar(escolhidos: DispositivosEscolhidos): Promise<void> {
    setErro(null);
    try {
      const recebida = await pedirToken(slug);
      setDispositivos(escolhidos);
      setConexao(recebida);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  if (erro) {
    return (
      <main className="mx-auto max-w-md p-8">
        <p className="text-red-600">{erro}</p>
      </main>
    );
  }

  if (!conexao || !dispositivos) {
    return <PreSala nomeDaSala={slug} onEntrar={(d) => void entrar(d)} />;
  }

  return (
    <LiveKitRoom
      token={conexao.token}
      serverUrl={conexao.wsUrl}
      connect
      options={opcoesDaSala}
      video={dispositivos.videoDeviceId !== null}
      audio={dispositivos.audioDeviceId !== null}
      // Sem handler de desconexao que derrube a sala: o LiveKit reconecta
      // sozinho, e jogar o usuario de volta para a pre-sala a cada queda
      // transitoria destruiria a sessao no meio de uma reconexao normal.
      className="flex h-screen flex-col bg-slate-950"
    >
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <GradeDeVideo />
        </div>
        <Chat aberto={chatAberto} onFechar={() => setChatAberto(false)} />
      </div>
      <BarraDeControles
        onSair={() => navigate('/')}
        chatAberto={chatAberto}
        onAlternarChat={() => setChatAberto((a) => !a)}
      />
      {/* Sem isto não sai áudio nenhum: é ele que anexa as tracks de áudio ao DOM. */}
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
