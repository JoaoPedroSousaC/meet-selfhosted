import { useId, useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react';

export type ChartSeries = {
  label: string;
  color: string;
  /** Um valor por instante de `times`; nulo onde não houve leitura. */
  values: Array<number | null>;
};

type Props = {
  /** Já com a unidade, ex.: "Latência (ms)". É o nome acessível do gráfico. */
  title: string;
  unit: string;
  /** Instante de cada leitura, em ms. */
  times: number[];
  series: ChartSeries[];
};

/**
 * Ordem fixa das cores de série. Validadas contra o fundo #1a1a1a: contraste
 * de pelo menos 3:1 e separação suficiente para quem tem daltonismo. Não
 * trocar nem reordenar sem validar de novo.
 */
export const SERIES_COLORS = ['#3987e5', '#d95926', '#199e70'] as const;

const SURFACE = '#1a1a1a';
const GRID = '#2c2c2a';
const BASELINE = '#383835';
const MUTED = '#898781';

const WIDTH = 640;
const HEIGHT = 180;
const PLOT = { left: 48, right: 12, top: 10, bottom: 24 };
const PLOT_WIDTH = WIDTH - PLOT.left - PLOT.right;
const PLOT_HEIGHT = HEIGHT - PLOT.top - PLOT.bottom;

/** O topo do eixo: o menor entre 1, 2, 5 e 10 × 10ⁿ que cobre o valor. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 5, 10].find((candidate) => candidate * magnitude >= max) ?? 10;
  return step * magnitude;
}

function coordinate(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/**
 * O `d` de um caminho SVG. Um nulo levanta a caneta: a linha não passa por
 * cima do que não foi medido.
 */
export function linePath(points: Array<{ x: number; y: number } | null>): string {
  const commands: string[] = [];
  let drawing = false;

  points.forEach((point, index) => {
    if (!point) {
      drawing = false;
      return;
    }
    const at = `${coordinate(point.x)} ${coordinate(point.y)}`;
    commands.push(`${drawing ? 'L' : 'M'}${at}`);
    // Ponto sem vizinho: um traço de comprimento zero, que a ponta arredondada
    // transforma num ponto visível.
    if (!drawing && !points[index + 1]) commands.push(`L${at}`);
    drawing = true;
  });

  return commands.join(' ');
}

function decimal(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function clock(ms: number, withSeconds: boolean): string {
  return new Date(ms).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
  });
}

export function LineChart({ title, unit, times, series }: Props): JSX.Element {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();

  const measured = series.flatMap((s) => s.values).filter((v): v is number => v !== null);

  if (times.length === 0 || measured.length === 0) {
    return (
      <figure className="rounded-xl border border-[#333] bg-[#1a1a1a] p-4">
        <figcaption className="mb-2 text-sm font-medium text-[#e8eaed]">{title}</figcaption>
        <p className="py-6 text-center text-sm text-gray-400">Sem leituras neste período.</p>
      </figure>
    );
  }

  const top = niceMax(Math.max(...measured));
  const start = times[0] ?? 0;
  const end = times.at(-1) ?? start;
  const span = Math.max(1, end - start);
  const x = (time: number): number => PLOT.left + ((time - start) / span) * PLOT_WIDTH;
  const y = (value: number): number => PLOT.top + (1 - value / top) * PLOT_HEIGHT;

  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    // A régua acha o instante: a pessoa mira num horário, não numa linha de 2 px.
    const inViewBox = ((event.clientX - box.left) / box.width) * WIDTH;
    const time = start + ((inViewBox - PLOT.left) / PLOT_WIDTH) * span;
    let nearest = 0;
    times.forEach((candidate, index) => {
      if (Math.abs(candidate - time) < Math.abs((times[nearest] ?? 0) - time)) nearest = index;
    });
    setHover(nearest);
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>): void => {
    if (event.key === 'Escape') {
      setHover(null);
      return;
    }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    setHover((current) => {
      if (current === null) return step === 1 ? 0 : times.length - 1;
      return Math.min(times.length - 1, Math.max(0, current + step));
    });
  };

  const hoveredTime = hover === null ? null : (times[hover] ?? null);

  return (
    <figure className="rounded-xl border border-[#333] bg-[#1a1a1a] p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span id={titleId} className="text-sm font-medium text-[#e8eaed]">
          {title}
        </span>
        {series.length > 1 && (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {series.map((s) => (
              <span key={s.label} className="flex items-center gap-1.5 text-xs text-[#c3c2b7]">
                <span
                  aria-hidden="true"
                  className="inline-block h-0.5 w-4 rounded"
                  style={{ backgroundColor: s.color }}
                />
                {s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>

      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-labelledby={titleId}
          tabIndex={0}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setHover(null)}
          className="w-full touch-none rounded focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
        >
          {[0, 0.5, 1].map((fraction) => (
            <g key={fraction}>
              <line
                x1={PLOT.left}
                x2={WIDTH - PLOT.right}
                y1={y(top * fraction)}
                y2={y(top * fraction)}
                stroke={fraction === 0 ? BASELINE : GRID}
                strokeWidth="1"
              />
              <text
                x={PLOT.left - 6}
                y={y(top * fraction)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill={MUTED}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {decimal(top * fraction)}
              </text>
            </g>
          ))}
          <text x={PLOT.left} y={HEIGHT - 6} fontSize="11" fill={MUTED}>
            {clock(start, false)}
          </text>
          <text x={WIDTH - PLOT.right} y={HEIGHT - 6} textAnchor="end" fontSize="11" fill={MUTED}>
            {clock(end, false)}
          </text>

          {series.map((s) => (
            <path
              key={s.label}
              data-series={s.label}
              d={linePath(
                s.values.map((value, index) =>
                  value === null ? null : { x: x(times[index] ?? start), y: y(value) },
                ),
              )}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {hover !== null && hoveredTime !== null && (
            <g>
              <line
                x1={x(hoveredTime)}
                x2={x(hoveredTime)}
                y1={PLOT.top}
                y2={HEIGHT - PLOT.bottom}
                stroke={MUTED}
                strokeWidth="1"
              />
              {series.map((s) => {
                const value = s.values[hover] ?? null;
                return value === null ? null : (
                  // O anel na cor do fundo mantém o ponto legível onde as linhas se cruzam.
                  <circle
                    key={s.label}
                    cx={x(hoveredTime)}
                    cy={y(value)}
                    r="4"
                    fill={s.color}
                    stroke={SURFACE}
                    strokeWidth="2"
                  />
                );
              })}
            </g>
          )}
        </svg>

        {hover !== null && hoveredTime !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 rounded-lg border border-[#333] bg-[#222] px-3 py-2 text-xs shadow-lg"
            // Do meio para a direita a caixa abre para a esquerda da régua,
            // para não sair do cartão.
            style={
              x(hoveredTime) > WIDTH * 0.6
                ? { right: `${100 - (x(hoveredTime) / WIDTH) * 100 + 1.5}%` }
                : { left: `${(x(hoveredTime) / WIDTH) * 100 + 1.5}%` }
            }
          >
            <div className="mb-1 text-[#898781]">{clock(hoveredTime, true)}</div>
            {series.map((s) => {
              const value = s.values[hover] ?? null;
              return (
                <div key={s.label} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-0.5 w-3 rounded"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="font-medium text-[#e8eaed] tabular-nums">
                    {value === null ? '—' : `${decimal(value)} ${unit}`}
                  </span>
                  <span className="text-[#c3c2b7]">{s.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </figure>
  );
}
