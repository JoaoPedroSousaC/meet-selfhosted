import { useEffect, useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { GradeDeVideo } from './GradeDeVideo';
import { pedirTokenDeObservacao, type ConexaoSala } from './api';

/**
 * Observação silenciosa, só para admin. Entra com o token hidden — invisível
 * aos participantes, sem publicar áudio nem vídeo — e apenas assiste. Não tem
 * barra de controles de mídia: não há o que mutar, já que nada é publicado.
 */
export function ModoObservacao(): JSX.Element {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const [conexao, setConexao] = useState<ConexaoSala | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    pedirTokenDeObservacao(slug)
      .then((c) => {
        if (ativo) setConexao(c);
      })
      .catch((e: Error) => {
        if (ativo) setErro(e.message);
      });
    return () => {
      ativo = false;
    };
  }, [slug]);

  if (erro) {
    return (
      <main className="mx-auto max-w-md p-8">
        <p className="text-red-600">{erro}</p>
        <button onClick={() => navigate('/painel')} className="mt-4 text-sm text-slate-500 underline">
          Voltar ao painel
        </button>
      </main>
    );
  }

  if (!conexao) {
    return <p className="p-8 text-slate-500">Entrando em silêncio…</p>;
  }

  return (
    <LiveKitRoom
      token={conexao.token}
      serverUrl={conexao.wsUrl}
      connect
      video={false}
      audio={false}
      // adaptiveStream desligado: ele só assina o vídeo quando há um tile
      // visível, mas o observador começa com a tela vazia — sem assinatura,
      // nenhum tile aparece, e sem tile nunca assina. Aqui o observador puxa
      // todas as câmeras direto.
      options={{ adaptiveStream: false }}
      className="flex h-screen flex-col bg-[#202124]"
    >
      {/* Sinal para o próprio operador — os participantes não veem isto, o
          observador é invisível para eles. É só um lembrete de estado. */}
      <div className="flex items-center justify-between gap-3 bg-[#3c4043] px-4 py-2">
        <span className="flex items-center gap-2 text-sm text-[#e8eaed]">
          <span aria-hidden="true">👁</span>
          Modo invisível — você vê e ouve, e ninguém sabe que você está aqui
        </span>
        <button
          onClick={() => navigate('/painel')}
          className="rounded-full bg-[#5f6368] px-4 py-1.5 text-sm text-white transition hover:bg-[#727579] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          Sair da observação
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <GradeDeVideo layout="automatico" fixado={null} onFixar={() => undefined} />
      </div>

      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
