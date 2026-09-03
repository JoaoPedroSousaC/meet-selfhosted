import type { CSSProperties, JSX } from 'react';
import { Track, type Participant } from 'livekit-client';
import { useMultibandTrackVolume } from '@livekit/components-react';

type Props = {
  participant: Participant;
};

/** Abaixo disto é ruído de sala, não fala: o halo ficaria tremendo à toa. */
const NOISE_FLOOR = 0.05;

/**
 * O anel já nasce visível e cresce daí. Fala de conversa entrega banda em
 * torno de 0.2 — proporcional puro daria 1.12, um filete de quatro pixels
 * escondido atrás do avatar. A raiz quadrada abre a parte de baixo da escala,
 * que é onde a voz humana vive.
 */
const BASE = 1.2;
const REACH = 0.6;

/** Volume que já vale opacidade cheia: acima disto o anel não muda mais. */
const FULL = 0.35;

/**
 * O anel que cresce com o volume da voz, atrás do avatar de quem está sem
 * câmera. As barrinhas do [SpeakingIndicator] dizem apenas "está falando"; aqui
 * dá para ver o quanto — é o que separa alguém falando de alguém que esbarrou
 * no microfone.
 *
 * O pai precisa ser `relative`: o halo se centraliza nele.
 */
export function SpeakingHalo({ participant }: Props): JSX.Element | null {
  const track = participant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  const [band = 0] = useMultibandTrackVolume(track, { bands: 1 });

  if (band < NOISE_FLOOR) return null;

  const level = Math.min(1, band);
  const scale = BASE + Math.sqrt(level) * REACH;
  // A opacidade acompanha o volume para o anel nascer de leve em vez de piscar
  // inteiro no primeiro fonema.
  const opacity = Math.min(1, level / FULL);

  return (
    <>
      {/* O disco de fora, que cresce com a voz. A escala vai numa variável para
          o `motion-safe` poder ignorá-la: sob prefers-reduced-motion ele fica
          parado, e quem fala continua marcado pelo anel e pelas barrinhas. */}
      <span
        aria-hidden="true"
        data-testid="speaking-halo"
        style={
          {
            '--halo': String(Number(scale.toFixed(3))),
            opacity: Number(opacity.toFixed(3)),
          } as CSSProperties
        }
        className="absolute inset-0 rounded-full bg-white/25 transition-[transform,opacity] duration-100 motion-safe:scale-[var(--halo)]"
      />
      {/* E o contorno fino colado no avatar, que só diz "está falando". */}
      <span
        aria-hidden="true"
        data-testid="speaking-ring"
        className="absolute inset-0 scale-[1.06] rounded-full border-2 border-white/80"
      />
    </>
  );
}
