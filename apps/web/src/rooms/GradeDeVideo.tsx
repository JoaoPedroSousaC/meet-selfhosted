import type { JSX } from 'react';
import { Track } from 'livekit-client';
import {
  isTrackReference,
  useIsSpeaking,
  useLocalParticipant,
  useTracks,
  VideoTrack,
} from '@livekit/components-react';
import { IndicadorDeConexao } from './IndicadorDeConexao';
import { IndicadorDeFala } from './IndicadorDeFala';
import { IconeAlfinete } from './PainelDePessoas';
import { chaveDe } from './fixacao';
import type { Layout } from './layout';

// Referência com track de verdade. useTracks devolve também placeholders —
// participantes sem nada publicado — e o VideoTrack não sabe renderizá-los.
type TrackRef = Extract<ReturnType<typeof useTracks>[number], { publication: unknown }>;

type Props = {
  layout: Layout;
  fixado: string | null;
  onFixar: (identity: string | null) => void;
};

function nomeDe(ref: TrackRef): string {
  return ref.participant.name || ref.participant.identity;
}

/** Rótulo do item: a tela de alguém não é a pessoa, e fixar uma não é a outra. */
function rotuloDe(ref: TrackRef): string {
  if (ref.source !== Track.Source.ScreenShare) return nomeDe(ref);
  return ref.participant.isLocal ? 'Sua tela' : `tela de ${nomeDe(ref)}`;
}

function chaveDoRef(ref: TrackRef): string {
  return chaveDe(ref.participant.identity, String(ref.source));
}

/** A própria tela nunca volta como vídeo: em qualquer tamanho é espelho. */
function ehPropriaTela(ref: TrackRef): boolean {
  return ref.source === Track.Source.ScreenShare && ref.participant.isLocal;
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
  return `repeat(${Math.max(1, Math.ceil(Math.sqrt(n)))}, minmax(0, 1fr))`;
}

function Tile({
  trackRef,
  fixado,
  onFixar,
}: {
  trackRef: TrackRef;
  fixado: boolean;
  onFixar: (identity: string | null) => void;
}): JSX.Element {
  const nome = rotuloDe(trackRef);
  const ehTela = trackRef.source === Track.Source.ScreenShare;
  const mudo = !ehTela && trackRef.participant.isMicrophoneEnabled === false;
  const falando = !ehTela && useIsSpeaking(trackRef.participant);

  return (
    <div
      // O anel azul enquanto fala é o mesmo sinal do Meet: dá para saber quem
      // está com a palavra sem ler nome nenhum.
      // h-full: sem altura definida o vídeo assume o tamanho intrínseco do
      // stream e estoura o contêiner — na grade o próprio grid segurava, mas
      // sozinho na sala ele cobria a barra de controles.
      className={`group relative h-full min-h-0 overflow-hidden rounded-lg bg-[#3c4043] transition ${
        falando ? 'ring-2 ring-[#8ab4f8]' : ''
      }`}
      data-testid="tile-participante"
    >
      {ehPropriaTela(trackRef) ? (
        // Só o ícone: o rótulo embaixo já diz que é a sua tela, e repetir a
        // frase no meio do tile seria dizer duas vezes a mesma coisa.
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
          className={`h-full w-full ${ehTela ? 'object-contain' : 'object-cover'}`}
        />
      )}

      <button
        type="button"
        aria-label={fixado ? `Desafixar ${nome}` : `Fixar ${nome}`}
        onClick={() => onFixar(fixado ? null : chaveDoRef(trackRef))}
        className={`absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
          fixado
            ? 'bg-[#8ab4f8] text-[#202124] opacity-100'
            : 'bg-black/50 text-white opacity-0 group-hover:opacity-100'
        }`}
      >
        <IconeAlfinete />
      </button>

      <span className="absolute bottom-2 left-3 flex items-center gap-1.5 text-sm text-white drop-shadow">
        {mudo ? <IconeMudo /> : <IndicadorDeFala participant={trackRef.participant} nome={nome} />}
        {nome}
        <IndicadorDeConexao participant={trackRef.participant} nome={nome} />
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

export function GradeDeVideo({ layout, fixado, onFixar }: Props): JSX.Element {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });
  const { localParticipant } = useLocalParticipant();

  // Descartar placeholders: só referências com track publicada são renderizáveis.
  const publicadas = tracks.filter(isTrackReference);
  const cameras = publicadas.filter((t) => t.source === Track.Source.Camera);
  const tela = publicadas.find((t) => t.source === Track.Source.ScreenShare);

  // A própria câmera vira miniatura sobreposta, como no Meet — e não mais um
  // tile igual aos outros competindo por espaço na grade.
  const propria = cameras.find((t) => t.participant.isLocal);
  const dosOutros = cameras.filter((t) => !t.participant.isLocal);

  const itemFixado = fixado ? publicadas.find((t) => chaveDoRef(t) === fixado) : undefined;

  // Fixar manda: ganha da apresentação e do layout escolhido, porque foi um
  // pedido explícito de quem está assistindo.
  const emDestaque = itemFixado ?? (layout === 'mosaico' ? undefined : tela);
  const usarPalco = emDestaque !== undefined;

  // Sozinho, a própria câmera é o conteúdo — e não uma miniatura no canto de
  // uma tela vazia. É assim que se confere o próprio enquadramento enquanto
  // espera alguém entrar.
  if (!tela && dosOutros.length === 0 && !itemFixado) {
    const nomeLocal = localParticipant.name || localParticipant.identity || '·';

    return (
      <div className="relative flex min-h-0 flex-1 flex-col p-3">
        <div className="relative min-h-0 flex-1">
          {propria ? (
            <Tile trackRef={propria} fixado={false} onFixar={onFixar} />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg bg-[#3c4043]">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#5f6368] text-2xl text-[#e8eaed]">
                {iniciais(nomeLocal)}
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
  const naFaixa =
    layout === 'destaque'
      ? []
      : publicadas.filter(
          (t) =>
            t !== emDestaque &&
            !(t.source === Track.Source.Camera && t.participant.isLocal),
        );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col p-3">
      {usarPalco ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
          <section className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="palco">
            <div className="mb-1.5 flex items-center gap-3">
              <p className="text-xs text-[#9aa0a6]">
                {itemFixado
                  ? `${rotuloDe(itemFixado)} está fixado na sua tela`
                  : emDestaque.participant.isLocal
                    ? 'Você está compartilhando a tela'
                    : `${nomeDe(emDestaque)} está compartilhando a tela`}
              </p>
              {itemFixado && (
                // Sem este botão a pessoa fica presa: o alfinete do tile sai
                // de cena junto com o tile que virou palco.
                <button
                  type="button"
                  aria-label={`Desafixar ${rotuloDe(itemFixado)}`}
                  onClick={() => onFixar(null)}
                  className="flex items-center gap-1 rounded-full bg-[#3c4043] px-3 py-1 text-xs text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
                >
                  <IconeAlfinete />
                  Desafixar
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-hidden rounded-lg bg-black">
              {emDestaque.source === Track.Source.ScreenShare &&
              emDestaque.participant.isLocal ? (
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
                <VideoTrack trackRef={emDestaque} className="h-full w-full object-contain" />
              )}
            </div>
          </section>

          {naFaixa.length > 0 && (
            <aside className="flex shrink-0 gap-3 overflow-x-auto lg:w-52 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto">
              {naFaixa.map((ref) => (
                <div
                  key={chaveDoRef(ref)}
                  className="aspect-video w-36 shrink-0 lg:w-full"
                >
                  <Tile trackRef={ref} fixado={chaveDoRef(ref) === fixado} onFixar={onFixar} />
                </div>
              ))}
            </aside>
          )}
        </div>
      ) : (
        <div
          className="grid min-h-0 flex-1 auto-rows-fr gap-3"
          style={{ gridTemplateColumns: colunas(naFaixa.length) }}
        >
          {naFaixa.map((ref) => (
            <Tile
              key={chaveDoRef(ref)}
              trackRef={ref}
              fixado={chaveDoRef(ref) === fixado}
              onFixar={onFixar}
            />
          ))}
        </div>
      )}

      {/* Miniatura própria: canto inferior direito, acima da barra. */}
      {propria && propria !== emDestaque && (
        <div className="absolute right-5 bottom-5 aspect-video w-40 overflow-hidden rounded-lg shadow-xl sm:w-52">
          <Tile trackRef={propria} fixado={chaveDoRef(propria) === fixado} onFixar={onFixar} />
        </div>
      )}
    </div>
  );
}
