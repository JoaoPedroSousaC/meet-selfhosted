import { useEffect, useState, type JSX } from 'react';
import { Track } from 'livekit-client';
import {
  isTrackReference,
  useIsSpeaking,
  useLocalParticipant,
  useParticipants,
  useTracks,
  VideoTrack,
} from '@livekit/components-react';
import { ConnectionIndicator } from './ConnectionIndicator';
import { SpeakingIndicator } from './SpeakingIndicator';
import { SpeakingHalo } from './SpeakingHalo';
import { PinIcon } from './PeoplePanel';
import { initials } from './names';
import { cameraPinKey, pinKey } from './pinning';
import { tileColumns } from './tiling';
import { useElementSize } from './useElementSize';
import type { Layout } from './layout';

// Referência com track de verdade. useTracks devolve também placeholders —
// participantes sem nada publicado — e o VideoTrack não sabe renderizá-los.
type TrackRef = Extract<ReturnType<typeof useTracks>[number], { publication: unknown }>;
type Person = TrackRef['participant'];

/**
 * Um lugar na tela. A grade é feita de pessoas, não de faixas: quem entra com
 * a câmera desligada não publica nada, e montar a grade a partir das faixas
 * fazia essa pessoa sumir — dava para ouvi-la e vê-la na lista, mas a tela
 * ficava igual à de quem está sozinho.
 *
 * `ref` ausente é exatamente esse caso: a pessoa está na sala, sem vídeo para
 * mostrar, e o lugar dela vira avatar.
 */
type Slot = {
  key: string;
  participant: Person;
  source: Track.Source;
  ref: TrackRef | null;
};

type Props = {
  layout: Layout;
  pinned: string | null;
  onPin: (identity: string | null) => void;
};

function nameOf(slot: Slot): string {
  return slot.participant.name || slot.participant.identity;
}

/** Rótulo do item: a tela de alguém não é a pessoa, e fixar uma não é a outra. */
function labelOf(slot: Slot): string {
  if (slot.source !== Track.Source.ScreenShare) return nameOf(slot);
  return slot.participant.isLocal ? 'Sua tela' : `tela de ${nameOf(slot)}`;
}

/** A própria tela nunca volta como vídeo: em qualquer tamanho é espelho. */
function isOwnScreen(slot: Slot): boolean {
  return slot.source === Track.Source.ScreenShare && slot.participant.isLocal;
}

function Avatar({
  name,
  participant,
  className = '',
}: {
  name: string;
  participant: Person;
  className?: string;
}): JSX.Element {
  return (
    <div className={`flex h-full w-full items-center justify-center bg-[#3c4043] ${className}`}>
      <span className="relative flex h-16 w-16 items-center justify-center">
        <SpeakingHalo participant={participant} />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#5f6368] text-xl text-[#e8eaed]">
          {initials(name)}
        </span>
      </span>
    </div>
  );
}

function Tile({
  slot,
  pinned,
  onPin,
}: {
  slot: Slot;
  pinned: boolean;
  onPin: (identity: string | null) => void;
}): JSX.Element {
  const name = labelOf(slot);
  const isScreen = slot.source === Track.Source.ScreenShare;
  const muted = !isScreen && slot.participant.isMicrophoneEnabled === false;
  const speaking = !isScreen && useIsSpeaking(slot.participant);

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
      {isOwnScreen(slot) ? (
        <div className="flex h-full w-full items-center justify-center bg-[#5f6368] text-[#9aa0a6]">
          <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
            <path
              d="M20 4H4a2 2 0 00-2 2v10a2 2 0 002 2h5v2h6v-2h5a2 2 0 002-2V6a2 2 0 00-2-2zm0 12H4V6h16v10z"
              fill="currentColor"
            />
          </svg>
        </div>
      ) : slot.ref ? (
        <VideoTrack
          trackRef={slot.ref}
          className={`h-full w-full ${isScreen ? 'object-contain' : 'object-cover'}`}
        />
      ) : (
        <Avatar name={nameOf(slot)} participant={slot.participant} />
      )}

      {/* Sem mouse não há hover que revele o alfinete: em tela de toque ele
          fica sempre à vista, senão fixar alguém no celular era impossível. O
          alvo de 40px é para o dedo — os 32px de antes eram para o cursor. */}
      <button
        type="button"
        aria-label={pinned ? `Desafixar ${name}` : `Fixar ${name}`}
        onClick={() => onPin(pinned ? null : slot.key)}
        className={`absolute top-1.5 right-1.5 flex h-10 w-10 items-center justify-center rounded-full transition focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
          pinned
            ? 'bg-[#8ab4f8] text-[#202124] opacity-100'
            : 'bg-[#202124]/75 text-white opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-[#3c4043] [@media(hover:none)]:opacity-100'
        }`}
      >
        <PinIcon />
      </button>

      {/* Etiqueta com fundo: sobre vídeo claro, texto branco com sombra some. */}
      <span className="absolute bottom-2 left-2 flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-sm text-white">
        {muted ? <MutedIcon /> : <SpeakingIndicator participant={slot.participant} name={name} />}
        <span className="truncate">{name}</span>
        <ConnectionIndicator participant={slot.participant} name={name} />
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
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  // A grade se mede para escolher as colunas: numa tela em pé duas pessoas
  // ficam empilhadas, e numa bem larga três cabem na mesma linha.
  const [gridRef, grid] = useElementSize<HTMLDivElement>();

  // Descartar placeholders: só referências com track publicada são renderizáveis.
  const published = tracks.filter(isTrackReference);
  const cameras = published.filter((t) => t.source === Track.Source.Camera);

  // Uma vaga por pessoa, com a câmera dela se houver. Publicação mutada conta
  // como sem vídeo: é a câmera desligada depois de entrar, e um retângulo
  // preto diz menos que o avatar.
  const people: Slot[] = participants
    // Quem não pode publicar não tem o que mostrar, nem agora nem depois: é o
    // observador invisível do painel. Sem isto ele veria a si mesmo num tile,
    // justo o contrário do que o modo promete.
    .filter((participant) => participant.permissions?.canPublish !== false)
    .map((participant) => {
      const ref = cameras.find((t) => t.participant.identity === participant.identity);
      return {
        key: cameraPinKey(participant.identity),
        participant,
        source: Track.Source.Camera,
        ref: ref && !ref.publication.isMuted ? ref : null,
      };
    });

  const screens: Slot[] = published
    .filter((t) => t.source === Track.Source.ScreenShare)
    .map((ref) => ({
      key: pinKey(ref.participant.identity, String(ref.source)),
      participant: ref.participant,
      source: Track.Source.ScreenShare,
      ref,
    }));

  // Ver a própria tela é opcional, e começa desligado: o palco explica o
  // espelho infinito antes, como no Meet. Ao parar de apresentar a escolha se
  // desfaz, para a próxima apresentação começar de novo pelo aviso.
  const [mirror, setMirror] = useState(false);
  const sharingOwnScreen = screens.some(isOwnScreen);
  useEffect(() => {
    if (!sharingOwnScreen) setMirror(false);
  }, [sharingOwnScreen]);

  // Você é um tile como qualquer outro, e o último da fila — é o padrão do
  // Meet. Como miniatura sobreposta a sua imagem tampava a de quem estava
  // falando assim que a sala enchia, justo quando cada lugar vale mais.
  const own = people.find((s) => s.participant.isLocal);
  const others = people.filter((s) => !s.participant.isLocal);
  const screen = screens[0];

  const roster = own ? [...others, ...screens, own] : [...others, ...screens];

  const pinnedItem = pinned ? [...people, ...screens].find((s) => s.key === pinned) : undefined;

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
          {own?.ref ? (
            <Tile slot={own} pinned={false} onPin={onPin} />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#3c4043]">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <SpeakingHalo participant={localParticipant} />
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[#5f6368] text-2xl text-[#e8eaed]">
                  {initials(localName)}
                </div>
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
  const inStrip = layout === 'spotlight' ? [] : roster.filter((s) => s !== spotlighted);

  // Miniatura só onde não sobrou lugar para você: no destaque, que apaga a
  // faixa de propósito. Em qualquer outro modo o seu tile está na tela, e
  // repetir a sua imagem por cima dos outros seria tirar espaço de graça.
  const asPip = own && own !== spotlighted && !inStrip.includes(own) ? own : undefined;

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
              {isOwnScreen(spotlighted) && !mirror ? (
                // A própria tela não volta sozinha: renderizá-la produz o
                // espelho infinito — a tela mostrando a tela mostrando a tela.
                // Quem quiser ver assim mesmo tem o botão; quem só quer saber
                // o que fazer tem o aviso, com as duas saídas do Meet.
                <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[#3c4043] px-6 text-center">
                  <p className="text-2xl text-[#e8eaed]">Você está apresentando</p>
                  <p className="max-w-xl text-sm text-[#9aa0a6]">
                    Para evitar o efeito de espelho infinito, não compartilhe sua tela inteira nem a
                    janela do navegador. Em vez disso, compartilhe apenas uma guia ou outra janela.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setMirror(true)}
                      className="rounded-full border border-[#5f6368] px-6 py-2.5 text-sm font-medium text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
                    >
                      Mostrar minha tela mesmo assim
                    </button>
                    <button
                      type="button"
                      onClick={() => void localParticipant.setScreenShareEnabled(false)}
                      className="rounded-full border border-[#5f6368] px-6 py-2.5 text-sm font-medium text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
                    >
                      Parar apresentação
                    </button>
                  </div>
                </div>
              ) : spotlighted.ref ? (
                <VideoTrack trackRef={spotlighted.ref} className="h-full w-full object-contain" />
              ) : (
                // Fixar quem está sem câmera é legítimo: dá para acompanhar
                // quem fala mesmo sem vídeo.
                <Avatar name={nameOf(spotlighted)} participant={spotlighted.participant} />
              )}
            </div>
          </section>

          {inStrip.length > 0 && (
            <aside
              data-testid="strip"
              className="scroll-slim flex shrink-0 gap-3 overflow-x-auto lg:w-52 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto"
            >
              {inStrip.map((slot) => (
                <div key={slot.key} className="aspect-video w-36 shrink-0 lg:w-full">
                  <Tile slot={slot} pinned={slot.key === pinned} onPin={onPin} />
                </div>
              ))}
            </aside>
          )}
        </div>
      ) : (
        <div
          ref={gridRef}
          data-testid="grid"
          className="grid min-h-0 flex-1 auto-rows-fr gap-2 sm:gap-3"
          style={{
            gridTemplateColumns: `repeat(${tileColumns(inStrip.length, grid.width, grid.height)}, minmax(0, 1fr))`,
          }}
        >
          {inStrip.map((slot) => (
            <Tile key={slot.key} slot={slot} pinned={slot.key === pinned} onPin={onPin} />
          ))}
        </div>
      )}

      {asPip && (
        <div
          data-testid="self-pip"
          className="absolute right-3 bottom-3 aspect-video w-28 overflow-hidden rounded-lg shadow-xl sm:right-5 sm:bottom-5 sm:w-40 lg:w-52"
        >
          <Tile slot={asPip} pinned={asPip.key === pinned} onPin={onPin} />
        </div>
      )}
    </div>
  );
}
