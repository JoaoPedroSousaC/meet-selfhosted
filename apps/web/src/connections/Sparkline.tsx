import type { JSX } from 'react';
import { SPARK_HEIGHT, SPARK_SLOTS, SPARK_WIDTH, sparkline } from './live';

const STROKE = '#3987e5';

/**
 * O traço da latência dos últimos 2 minutos, ao lado do número de agora: diz
 * se o valor é um pico isolado ou uma piora que vem crescendo.
 */
export function Sparkline({
  values,
}: {
  values: ReadonlyArray<number | null>;
}): JSX.Element | null {
  const segments = sparkline(values);
  if (segments.length === 0) return null;

  const measured = values.slice(-SPARK_SLOTS).filter((v): v is number => v !== null);
  const label = `latência nos últimos 2 min: de ${Math.min(...measured)} a ${Math.max(...measured)} ms`;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      preserveAspectRatio="none"
      className="h-[22px] w-16 shrink-0 overflow-visible"
    >
      <line
        x1={0}
        y1={SPARK_HEIGHT - 1}
        x2={SPARK_WIDTH}
        y2={SPARK_HEIGHT - 1}
        stroke="#2c2c2a"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {segments.map((segment) =>
        segment.length === 1 ? (
          // Leitura isolada entre buracos: um ponto, já que não há linha a traçar.
          <circle key={segment[0]?.x} cx={segment[0]?.x} cy={segment[0]?.y} r={1.5} fill={STROKE} />
        ) : (
          <polyline
            key={segment[0]?.x}
            points={segment.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={STROKE}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ),
      )}
    </svg>
  );
}
