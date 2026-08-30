import type { JSX } from 'react';
import { Track } from 'livekit-client';
import { isTrackReference, useTracks, VideoTrack } from '@livekit/components-react';
import { maoEstaLevantada } from './reacoes';

// Referência com track de verdade. useTracks devolve também placeholders —
// participantes sem nada publicado — e o VideoTrack não sabe renderizá-los.
type TrackRef = Extract<ReturnType<typeof useTracks>[number], { publication: unknown }>;

function nomeDe(ref: TrackRef): string {
  return ref.participant.name || ref.participant.identity;
}

function Tile({ trackRef }: { trackRef: TrackRef }): JSX.Element {
  return (
    <div
      className="relative aspect-video overflow-hidden rounded bg-slate-900"
      data-testid="tile-participante"
    >
      <VideoTrack trackRef={trackRef} className="h-full w-full object-cover" />
      <span className="absolute bottom-1 left-2 text-xs text-white/90">{nomeDe(trackRef)}</span>
      {maoEstaLevantada(trackRef.participant.attributes) && (
        <span
          className="absolute top-1 right-2 text-lg"
          role="img"
          aria-label={`${nomeDe(trackRef)} levantou a mão`}
        >
          ✋
        </span>
      )}
    </div>
  );
}

export function GradeDeVideo(): JSX.Element {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  if (tracks.length === 0) {
    return <p className="p-8 text-slate-400">Ninguém com câmera ligada ainda.</p>;
  }

  // Descartar placeholders: só referências com track publicada são renderizáveis.
  const publicadas = tracks.filter(isTrackReference);
  const cameras = publicadas.filter((t) => t.source === Track.Source.Camera);
  const tela = publicadas.find((t) => t.source === Track.Source.ScreenShare);

  // Sem tela compartilhada: grade simples.
  if (!tela) {
    return (
      <div className="grid flex-1 grid-cols-1 gap-2 overflow-y-auto p-2 sm:grid-cols-2 lg:grid-cols-3">
        {cameras.map((ref) => (
          <Tile key={`${ref.participant.identity}-${ref.source}`} trackRef={ref} />
        ))}
      </div>
    );
  }

  // Com tela compartilhada: ela e o conteúdo, as câmeras viram faixa. Sem isso
  // a tela seria só mais um quadradinho — inútil para ler código ou slide.
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 lg:flex-row">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="palco">
        <p className="mb-1 text-xs text-slate-400">{nomeDe(tela)} está compartilhando a tela</p>
        <div className="min-h-0 flex-1 overflow-hidden rounded bg-black">
          <VideoTrack trackRef={tela} className="h-full w-full object-contain" />
        </div>
      </section>
      <aside className="flex shrink-0 gap-2 overflow-x-auto lg:w-56 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto">
        {cameras.map((ref) => (
          <div key={`${ref.participant.identity}-${ref.source}`} className="w-40 shrink-0 lg:w-full">
            <Tile trackRef={ref} />
          </div>
        ))}
      </aside>
    </div>
  );
}
