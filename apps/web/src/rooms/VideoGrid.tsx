import type { JSX } from 'react';
import { Track } from 'livekit-client';
import {
  isTrackReference,
  useIsSpeaking,
  useLocalParticipant,
  useTracks,
  VideoTrack,
} from '@livekit/components-react';
import { ConnectionIndicator } from './ConnectionIndicator';
import { SpeakingIndicator } from './SpeakingIndicator';
import { PinIcon } from './PeoplePanel';
import { pinKey } from './pinning';
import type { Layout } from './layout';

// Referência com track de verdade. useTracks devolve também placeholders —
// participantes sem nada publicado — e o VideoTrack não sabe renderizá-los.
type TrackRef = Extract<ReturnType<typeof useTracks>[number], { publication: unknown }>;

type Props = {
  layout: Layout;
  pinned: string | null;
  onPin: (identity: string | null) => void;
};

function nameOf(ref: TrackRef): string {
  return ref.participant.name || ref.participant.identity;
}

/** Rótulo do item: a tela de alguém não é a pessoa, e fixar uma não é a outra. */
function labelOf(ref: TrackRef): string {
  if (ref.source !== Track.Source.ScreenShare) return nameOf(ref);
  return ref.participant.isLocal ? 'Sua tela' : `tela de ${nameOf(ref)}`;
}

function refPinKey(ref: TrackRef): string {
  return pinKey(ref.participant.identity, String(ref.source));
}

/** A própria tela nunca volta como vídeo: em qualquer tamanho é espelho. */
function isOwnScreen(ref: TrackRef): boolean {
  return ref.source === Track.Source.ScreenShare && ref.participant.isLocal;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

/**
 * Quantas colunas para n pessoas. O Meet mantém os tiles perto do quadrado:
 * uma raiz quadrada arredondada dá exatamente isso sem tabela de casos.
 */
function columns(n: number): string {
  return `repeat(${Math.max(1, Math.ceil(Math.sqrt(n)))}, minmax(0, 1fr))`;
}

function Tile({
  trackRef,
  pinned,
  onPin,
}: {
  trackRef: TrackRef;
  pinned: boolean;
  onPin: (identity: string | null) => void;
}): JSX.Element {
  const name = labelOf(trackRef);
  const isScreen = trackRef.source === Track.Source.ScreenShare;
  const muted = !isScreen && trackRef.participant.isMicrophoneEnabled === false;
  const speaking = !isScreen && useIsSpeaking(trackRef.participant);

  return (
    <div
      // h-full: sem altura definida o vídeo assume o tamanho intrínseco do
      // stream e estoura o contêiner — na grade o próprio grid segurava, mas
      // sozinho na sala ele cobria a barra de controles.
      className={`group relative h-full min-h-0 overflow-hidden rounded-lg bg-[#3c4043] transition ${
        speaking ? 'ring-2 ring-[#8ab4f8]' : ''
      }`}
      data-testid="participant-tile"
    >
      {isOwnScreen(trackRef) ? (
        <div className="flex h-full w-full items-center justify-center bg-[#5f6368] text-[#9aa0a6]">
          <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
            <path
              d="M20 4H4a2 2 0 00-2 2v10a2 2 0 002 2h5v2h6v-2h5a2 2 0 002-2V6a2 2 0 00-2-2zm0 12H4V6h16v10z"
              fill="currentColor"
            />
          </svg>
        </div>
      ) : (
        <VideoTrack
          trackRef={trackRef}
          className={`h-full w-full ${isScreen ? 'object-contain' : 'object-cover'}`}
        />
      )}

      <button
        type="button"
        aria-label={pinned ? `Desafixar ${name}` : `Fixar ${name}`}
        onClick={() => onPin(pinned ? null : refPinKey(trackRef))}
        className={`absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
          pinned
            ? 'bg-[#8ab4f8] text-[#202124] opacity-100'
            : 'bg-black/50 text-white opacity-0 group-hover:opacity-100'
        }`}
      >
        <PinIcon />
      </button>

      <span className="absolute bottom-2 left-3 flex items-center gap-1.5 text-sm text-white drop-shadow">
        {muted ? (
          <MutedIcon />
        ) : (
          <SpeakingIndicator participant={trackRef.participant} name={name} />
        )}
        {name}
        <ConnectionIndicator participant={trackRef.participant} name={name} />
      </span>
    </div>
  );
}

function MutedIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#f28b82]" aria-hidden="true">
      <path
        d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
        fill="currentColor"
      />
    </svg>
  );
}

export function VideoGrid({ layout, pinned, onPin }: Props): JSX.Element {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });
  const { localParticipant } = useLocalParticipant();

  // Descartar placeholders: só referências com track publicada são renderizáveis.
  const published = tracks.filter(isTrackReference);
  const cameras = published.filter((t) => t.source === Track.Source.Camera);
  const screen = published.find((t) => t.source === Track.Source.ScreenShare);

  // A própria câmera vira miniatura sobreposta, como no Meet — e não mais um
  // tile igual aos outros competindo por espaço na grade.
  const own = cameras.find((t) => t.participant.isLocal);
  const others = cameras.filter((t) => !t.participant.isLocal);

  const pinnedItem = pinned ? published.find((t) => refPinKey(t) === pinned) : undefined;

  // Fixar manda: ganha da apresentação e do layout escolhido, porque foi um
  // pedido explícito de quem está assistindo.
  const spotlighted = pinnedItem ?? (layout === 'grid' ? undefined : screen);
  const useStage = spotlighted !== undefined;

  // Sozinho, a própria câmera é o conteúdo — e não uma miniatura no canto de
  // uma tela vazia. É assim que se confere o próprio enquadramento enquanto
  // espera alguém entrar.
  if (!screen && others.length === 0 && !pinnedItem) {
    const localName = localParticipant.name || localParticipant.identity || '·';

    return (
      <div className="relative flex min-h-0 flex-1 flex-col p-3">
        <div className="relative min-h-0 flex-1">
          {own ? (
            <Tile trackRef={own} pinned={false} onPin={onPin} />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#3c4043]">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#5f6368] text-2xl text-[#e8eaed]">
                {initials(localName)}
              </div>
              <p className="text-sm text-[#9aa0a6]">Sua câmera está desligada</p>
            </div>
          )}

          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
            <p className="rounded-full bg-black/60 px-4 py-1.5 text-sm text-[#e8eaed]">
              Você é a única pessoa aqui — compartilhe o código da sala
            </p>
          </div>
        </div>
      </div>
    );
  }

  // No destaque, o resto some da tela. Nos outros modos, vira faixa — e a
  // faixa leva tudo o que não está no palco, apresentação inclusive. Antes só
  // levava câmeras, então fixar alguém fazia a tela compartilhada sumir sem
  // deixar caminho de volta.
  const inStrip =
    layout === 'spotlight'
      ? []
      : published.filter(
          (t) => t !== spotlighted && !(t.source === Track.Source.Camera && t.participant.isLocal),
        );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col p-3">
      {useStage ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
          <section className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="stage">
            <div className="mb-1.5 flex items-center gap-3">
              <p className="text-xs text-[#9aa0a6]">
                {pinnedItem
                  ? `${labelOf(pinnedItem)} está fixado na sua tela`
                  : spotlighted.participant.isLocal
                    ? 'Você está compartilhando a tela'
                    : `${nameOf(spotlighted)} está compartilhando a tela`}
              </p>
              {pinnedItem && (
                // Sem este botão a pessoa fica presa: o alfinete do tile sai
                // de cena junto com o tile que virou palco.
                <button
                  type="button"
                  aria-label={`Desafixar ${labelOf(pinnedItem)}`}
                  onClick={() => onPin(null)}
                  className="flex items-center gap-1 rounded-full bg-[#3c4043] px-3 py-1 text-xs text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
                >
                  <PinIcon />
                  Desafixar
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-hidden rounded-lg bg-black">
              {spotlighted.source === Track.Source.ScreenShare &&
              spotlighted.participant.isLocal ? (
                // A própria tela não volta para você: renderizá-la produz o
                // espelho infinito — a tela mostrando a tela mostrando a tela.
                <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#3c4043]">
                  <p className="text-lg text-[#e8eaed]">Você está apresentando</p>
                  <p className="max-w-sm px-6 text-center text-sm text-[#9aa0a6]">
                    As outras pessoas estão vendo o que você compartilhou.
                  </p>
                  <button
                    type="button"
                    onClick={() => void localParticipant.setScreenShareEnabled(false)}
                    className="rounded-full bg-[#ea4335] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#f28b82] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                  >
                    Parar de apresentar
                  </button>
                </div>
              ) : (
                <VideoTrack trackRef={spotlighted} className="h-full w-full object-contain" />
              )}
            </div>
          </section>

          {inStrip.length > 0 && (
            <aside className="flex shrink-0 gap-3 overflow-x-auto lg:w-52 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto">
              {inStrip.map((ref) => (
                <div key={refPinKey(ref)} className="aspect-video w-36 shrink-0 lg:w-full">
                  <Tile trackRef={ref} pinned={refPinKey(ref) === pinned} onPin={onPin} />
                </div>
              ))}
            </aside>
          )}
        </div>
      ) : (
        <div
          className="grid min-h-0 flex-1 auto-rows-fr gap-3"
          style={{ gridTemplateColumns: columns(inStrip.length) }}
        >
          {inStrip.map((ref) => (
            <Tile
              key={refPinKey(ref)}
              trackRef={ref}
              pinned={refPinKey(ref) === pinned}
              onPin={onPin}
            />
          ))}
        </div>
      )}

      {own && own !== spotlighted && (
        <div className="absolute right-5 bottom-5 aspect-video w-40 overflow-hidden rounded-lg shadow-xl sm:w-52">
          <Tile trackRef={own} pinned={refPinKey(own) === pinned} onPin={onPin} />
        </div>
      )}
    </div>
  );
}
