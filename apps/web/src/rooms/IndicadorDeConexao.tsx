import type { JSX } from 'react';
import { ConnectionQuality, type Participant } from 'livekit-client';
import { useConnectionQualityIndicator } from '@livekit/components-react';

type Props = {
  participant: Participant;
  nome: string;
  /** Na lista de pessoas o status aparece sempre; no tile, só quando degrada. */
  sempre?: boolean;
};

const DESCRICAO: Record<ConnectionQuality, string> = {
  [ConnectionQuality.Excellent]: 'conexão boa',
  [ConnectionQuality.Good]: 'conexão boa',
  [ConnectionQuality.Poor]: 'conexão instável',
  [ConnectionQuality.Lost]: 'sem conexão',
  [ConnectionQuality.Unknown]: 'conexão desconhecida',
};

export function IndicadorDeConexao({ participant, nome, sempre }: Props): JSX.Element | null {
  const { quality } = useConnectionQualityIndicator({ participant });

  const degradada = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
  if (!degradada && !sempre) return null;

  const barras = quality === ConnectionQuality.Lost ? 0 : degradada ? 1 : 3;
  const cor =
    quality === ConnectionQuality.Lost
      ? 'text-[#ea4335]'
      : degradada
        ? 'text-[#fdd663]'
        : 'text-[#81c995]';

  return (
    <span
      role="img"
      aria-label={`${nome}: ${DESCRICAO[quality]}`}
      className={`inline-flex items-end gap-px ${cor}`}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{ height: `${4 + i * 3}px` }}
          className={`w-1 rounded-sm ${i < barras ? 'bg-current' : 'bg-current opacity-25'}`}
        />
      ))}
    </span>
  );
}
