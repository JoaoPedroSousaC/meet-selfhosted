import { useEffect, useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { VideoGrid } from './VideoGrid';
import { requestWatchToken, type RoomConnection } from './api';

/**
 * Observação silenciosa, só para admin. Entra com o token hidden — invisível
 * aos participantes, sem publicar áudio nem vídeo — e apenas assiste. Não tem
 * barra de controles de mídia: não há o que mutar, já que nada é publicado.
 */
export function ObservationMode(): JSX.Element {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    requestWatchToken(slug)
      .then((c) => {
        if (active) setConnection(c);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (error) {
    return (
      <main className="mx-auto max-w-md p-8">
        <p className="text-red-600">{error}</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="mt-4 text-sm text-slate-500 underline"
        >
          Voltar ao painel
        </button>
      </main>
    );
  }

  if (!connection) {
    return <p className="p-8 text-slate-500">Entrando em silêncio…</p>;
  }

  return (
    <LiveKitRoom
      token={connection.token}
      serverUrl={connection.wsUrl}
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
      <div className="flex items-center justify-between gap-3 bg-[#3c4043] px-4 py-2">
        <span className="flex items-center gap-2 text-sm text-[#e8eaed]">
          <span aria-hidden="true">👁</span>
          Modo invisível — você vê e ouve, e ninguém sabe que você está aqui
        </span>
        <button
          onClick={() => navigate('/dashboard')}
          className="rounded-full bg-[#5f6368] px-4 py-1.5 text-sm text-white transition hover:bg-[#727579] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          Sair da observação
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <VideoGrid layout="auto" pinned={null} onPin={() => undefined} />
      </div>

      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
