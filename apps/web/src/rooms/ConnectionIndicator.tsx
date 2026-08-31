import type { JSX } from 'react';
import { ConnectionQuality, type Participant } from 'livekit-client';
import { useConnectionQualityIndicator } from '@livekit/components-react';

type Props = {
  participant: Participant;
  name: string;
  /** Na lista de pessoas o status aparece sempre; no tile, só quando degrada. */
  always?: boolean;
};

const DESCRIPTION: Record<ConnectionQuality, string> = {
  [ConnectionQuality.Excellent]: 'conexão boa',
  [ConnectionQuality.Good]: 'conexão boa',
  [ConnectionQuality.Poor]: 'conexão instável',
  [ConnectionQuality.Lost]: 'sem conexão',
  [ConnectionQuality.Unknown]: 'conexão desconhecida',
};

export function ConnectionIndicator({ participant, name, always }: Props): JSX.Element | null {
  const { quality } = useConnectionQualityIndicator({ participant });

  const degraded = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
  if (!degraded && !always) return null;

  const bars = quality === ConnectionQuality.Lost ? 0 : degraded ? 1 : 3;
  const color =
    quality === ConnectionQuality.Lost
      ? 'text-[#ea4335]'
      : degraded
        ? 'text-[#fdd663]'
        : 'text-[#81c995]';

  return (
    <span
      role="img"
      aria-label={`${name}: ${DESCRIPTION[quality]}`}
      className={`inline-flex items-end gap-px ${color}`}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{ height: `${4 + i * 3}px` }}
          className={`w-1 rounded-sm ${i < bars ? 'bg-current' : 'bg-current opacity-25'}`}
        />
      ))}
    </span>
  );
}
