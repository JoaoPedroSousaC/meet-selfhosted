import type { JSX } from 'react';
import type { Participant } from 'livekit-client';
import { useIsSpeaking } from '@livekit/components-react';

type Props = {
  participant: Participant;
  name: string;
};

/**
 * Barras animadas enquanto a pessoa fala — a confirmação de que o microfone
 * está de fato captando, que o ícone de "microfone ligado" sozinho não dá.
 * A animação respeita prefers-reduced-motion: sem ela, as barras ficam paradas
 * e o indicador continua legível pela simples presença.
 */
export function SpeakingIndicator({ participant, name }: Props): JSX.Element | null {
  const speaking = useIsSpeaking(participant);
  if (!speaking) return null;

  return (
    <span
      role="img"
      aria-label={`${name} está falando`}
      className="inline-flex items-center gap-0.5"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{ animationDelay: `${i * 140}ms` }}
          className="h-3 w-0.5 rounded-full bg-[#8ab4f8] motion-safe:animate-[speaking_900ms_ease-in-out_infinite]"
        />
      ))}
    </span>
  );
}
