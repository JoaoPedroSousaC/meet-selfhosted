import type { JSX } from 'react';
import { Track } from 'livekit-client';
import { isTrackReference, useTracks, VideoTrack } from '@livekit/components-react';

// Referência com track de verdade. useTracks devolve também placeholders —
// participantes sem nada publicado — e o VideoTrack não sabe renderizá-los.
type TrackRef = Extract<ReturnType<typeof useTracks>[number], { publication: unknown }>;

function nomeDe(ref: TrackRef): string {
  return ref.participant.name || ref.participant.identity;
}

function iniciais(nome: string): string {
  return nome
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

/**
 * Quantas colunas para n pessoas. O Meet mantém os tiles perto do quadrado:
 * uma raiz quadrada arredondada dá exatamente isso sem tabela de casos.
 */
function colunas(n: number): string {
  const c = Math.ceil(Math.sqrt(n));
  return `repeat(${c}, minmax(0, 1fr))`;
}

function Tile({ trackRef, principal }: { trackRef: TrackRef; principal?: boolean }): JSX.Element {
  const nome = nomeDe(trackRef);
  const mudo = trackRef.participant.isMicrophoneEnabled === false;

  return (
    <div
      className="relative overflow-hidden rounded-lg bg-[#3c4043]"
      data-testid="tile-participante"
    >
      <VideoTrack
        trackRef={trackRef}
        className={`h-full w-full ${principal ? 'object-contain' : 'object-cover'}`}
      />
      <span className="absolute bottom-2 left-3 flex items-center gap-1.5 text-sm text-white drop-shadow">
        {mudo && <IconeMudo />}
        {nome}
      </span>
    </div>
  );
}

function IconeMudo(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#f28b82]" aria-hidden="true">
      <path
        d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
        fill="currentColor"
      />
    </svg>
  );
}

export function GradeDeVideo(): JSX.Element {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  // Descartar placeholders: só referências com track publicada são renderizáveis.
  const publicadas = tracks.filter(isTrackReference);
  const cameras = publicadas.filter((t) => t.source === Track.Source.Camera);
  const tela = publicadas.find((t) => t.source === Track.Source.ScreenShare);

  // A própria câmera vira miniatura sobreposta, como no Meet — e não mais um
  // tile igual aos outros competindo por espaço na grade.
  const propria = cameras.find((t) => t.participant.isLocal);
  const dosOutros = cameras.filter((t) => !t.participant.isLocal);

  const vazio = !tela && dosOutros.length === 0;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col p-3">
      {vazio ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#3c4043] text-2xl text-[#e8eaed]">
            {propria ? iniciais(nomeDe(propria)) : '·'}
          </div>
          <p className="text-[#9aa0a6]">Você é a única pessoa aqui</p>
          <p className="text-sm text-[#5f6368]">
            Compartilhe o código da sala para alguém entrar
          </p>
        </div>
      ) : tela ? (
        // Apresentação: a tela ocupa o palco e as câmeras viram faixa.
        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
          <section className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="palco">
            <p className="mb-1.5 text-xs text-[#9aa0a6]">
              {nomeDe(tela)} está compartilhando a tela
            </p>
            <div className="min-h-0 flex-1 overflow-hidden rounded-lg bg-black">
              <VideoTrack trackRef={tela} className="h-full w-full object-contain" />
            </div>
          </section>
          <aside className="flex shrink-0 gap-3 overflow-x-auto lg:w-52 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto">
            {dosOutros.map((ref) => (
              <div
                key={`${ref.participant.identity}-${ref.source}`}
                className="aspect-video w-36 shrink-0 lg:w-full"
              >
                <Tile trackRef={ref} />
              </div>
            ))}
          </aside>
        </div>
      ) : (
        <div
          className="grid min-h-0 flex-1 auto-rows-fr gap-3"
          style={{ gridTemplateColumns: colunas(dosOutros.length) }}
        >
          {dosOutros.map((ref) => (
            <Tile key={`${ref.participant.identity}-${ref.source}`} trackRef={ref} />
          ))}
        </div>
      )}

      {/* Miniatura própria: canto inferior direito, acima da barra. */}
      {propria && !vazio && (
        <div className="absolute right-5 bottom-5 aspect-video w-40 overflow-hidden rounded-lg shadow-xl sm:w-52">
          <Tile trackRef={propria} />
        </div>
      )}
    </div>
  );
}
