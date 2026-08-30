import { useMemo, useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { pedirToken, pedirTokenDeConvidado, type ConexaoSala } from './api';
import { useAuth } from '../auth/AuthContext';
import { EntradaDeConvidado } from './EntradaDeConvidado';
import { PreSala, type DispositivosEscolhidos } from './PreSala';
import { GradeDeVideo } from './GradeDeVideo';
import { BarraDeControles } from './BarraDeControles';
import { Chat } from './Chat';

export function SalaPage(): JSX.Element {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { user, loading: carregandoSessao } = useAuth();
  const [nomeDeConvidado, setNomeDeConvidado] = useState<string | null>(null);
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

  /**
   * O convidado pede o token já ao informar o nome, e não depois da pré-sala:
   * assim uma sala inexistente falha na hora, em vez de só depois da pessoa
   * ter escolhido câmera e microfone à toa.
   */
  async function entrarComoConvidado(nome: string): Promise<void> {
    const recebida = await pedirTokenDeConvidado(slug, nome);
    setNomeDeConvidado(nome);
    setConexao(recebida);
  }

  async function entrar(escolhidos: DispositivosEscolhidos): Promise<void> {
    setErro(null);
    try {
      // O convidado já obteve o token ao se identificar; quem tem conta o pede
      // agora, com a identity vinda da sessão.
      const recebida = conexao ?? (await pedirToken(slug));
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

  if (carregandoSessao) {
    return <p className="p-8 text-slate-500">Carregando…</p>;
  }

  // Sem conta, o primeiro passo é dizer o nome. Só depois vem a pré-sala.
  if (!user && nomeDeConvidado === null) {
    return (
      <EntradaDeConvidado nomeDaSala={slug} onEntrar={entrarComoConvidado} />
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
      className="flex h-screen flex-col bg-[#202124]"
    >
      <div className="flex min-h-0 flex-1 gap-3 pr-3 pb-0 lg:pr-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <GradeDeVideo />
        </div>
        <div className="hidden py-3 lg:block" />
        <Chat aberto={chatAberto} onFechar={() => setChatAberto(false)} />
      </div>

      <footer className="flex items-center justify-between px-4">
        <span className="hidden w-48 truncate text-sm text-[#e8eaed] sm:block">{slug}</span>
        <BarraDeControles
          onSair={() => navigate('/')}
          chatAberto={chatAberto}
          onAlternarChat={() => setChatAberto((a) => !a)}
        />
        <span className="hidden w-48 sm:block" />
      </footer>
      {/* Sem isto não sai áudio nenhum: é ele que anexa as tracks de áudio ao DOM. */}
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
