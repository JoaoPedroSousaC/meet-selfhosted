import { useState, type JSX } from 'react';
import { useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { pedirToken, type ConexaoSala } from './api';
import { PreSala, type DispositivosEscolhidos } from './PreSala';
import { GradeDeVideo } from './GradeDeVideo';

export function SalaPage(): JSX.Element {
  const { slug = '' } = useParams();
  const [conexao, setConexao] = useState<ConexaoSala | null>(null);
  const [dispositivos, setDispositivos] = useState<DispositivosEscolhidos | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function entrar(escolhidos: DispositivosEscolhidos): Promise<void> {
    setErro(null);
    try {
      setDispositivos(escolhidos);
      setConexao(await pedirToken(slug));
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
      video={dispositivos.videoDeviceId ? { deviceId: dispositivos.videoDeviceId } : false}
      audio={dispositivos.audioDeviceId ? { deviceId: dispositivos.audioDeviceId } : false}
      onDisconnected={() => setConexao(null)}
      className="min-h-screen bg-slate-950"
    >
      <GradeDeVideo />
      {/* Sem isto não sai áudio nenhum: é ele que anexa as tracks de áudio ao DOM. */}
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
