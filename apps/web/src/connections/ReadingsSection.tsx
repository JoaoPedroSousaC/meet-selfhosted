import { useId, useMemo, useState, type JSX, type ReactNode } from 'react';
import type { SampleView, TimelineEvent } from './api';
import { formatClock } from './format';
import { LineChart, SERIES_COLORS } from './LineChart';
import {
  HOUR_TIP,
  READING_COLUMNS,
  READING_GROUPS,
  arrangeRows,
  countLabel,
  readingRows,
  type EventRow,
  type GroupKey,
  type Mark,
  type ReadingCell,
  type ReadingColumn,
  type SampleRow,
} from './readings';

type View = 'tabela' | 'graficos';

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// A cor está só na marca; o texto do valor nunca muda de cor pelo estado.
const MARK_STYLE: Record<Mark, string> = {
  good: 'rounded-full bg-[#0ca30c]',
  warn: 'rounded-full bg-[#fab219]',
  // Quadrada, além de vermelha: ruim se distingue de atenção sem depender da cor.
  bad: 'rounded-[1px] bg-[#e5534b]',
};

/** Dita pelo leitor de tela depois do valor, já que a marca é só visual. */
const MARK_WORD: Partial<Record<Mark, string>> = { warn: 'atenção', bad: 'ruim' };

function MarkDot({ mark }: { mark: Mark }): JSX.Element {
  return <span aria-hidden="true" className={cx('size-[7px] shrink-0', MARK_STYLE[mark])} />;
}

const FOCUS = 'focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none';

function Toggle({
  pressed,
  locked = false,
  onClick,
  children,
}: {
  pressed: boolean;
  /** O último grupo à mostra: o clique não esconde a tabela inteira. */
  locked?: boolean;
  onClick: () => void;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-disabled={locked || undefined}
      title={locked ? 'Pelo menos um grupo de colunas fica à mostra' : undefined}
      onClick={locked ? undefined : onClick}
      className={cx(
        'inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[13px] transition-colors md:min-h-9',
        'focus-visible:ring-offset-2 focus-visible:ring-offset-[#111111]',
        FOCUS,
        pressed
          ? 'border-[#3d5a8a] bg-[#22314a] text-[#e8eaed]'
          : 'border-[#3a3a3a] text-[#bdc1c6] hover:border-[#5f6368] hover:text-[#e8eaed]',
        locked ? 'cursor-not-allowed' : 'cursor-pointer',
      )}
    >
      {pressed && (
        <span aria-hidden="true" className="text-xs text-[#8ab4f8]">
          ✓
        </span>
      )}
      {children}
    </button>
  );
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }): JSX.Element {
  const options: Array<[View, string]> = [
    ['tabela', 'Tabela'],
    ['graficos', 'Gráficos'],
  ];
  return (
    <div
      role="group"
      aria-label="Como ver as leituras"
      className="inline-flex rounded-[10px] border border-[#333] bg-[#161616] p-[3px]"
    >
      {options.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={cx(
            'min-h-10 cursor-pointer rounded-[7px] px-4 text-[13px] transition-colors md:min-h-[34px]',
            FOCUS,
            view === value ? 'bg-[#2d2f33] text-[#e8eaed]' : 'text-[#9aa0a6] hover:text-[#e8eaed]',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Charts({ samples }: { samples: SampleView[] }): JSX.Element {
  const times = samples.map((s) => Date.parse(s.at));
  const [first, second, third] = SERIES_COLORS;

  return (
    <div className="grid gap-4">
      <LineChart
        title="Latência (ms)"
        unit="ms"
        times={times}
        series={[{ label: 'RTT', color: first, values: samples.map((s) => s.rttMs) }]}
      />
      <LineChart
        title="Perda de pacotes (%)"
        unit="%"
        times={times}
        series={[
          { label: 'Envio', color: first, values: samples.map((s) => s.upLossPct) },
          { label: 'Recebimento', color: second, values: samples.map((s) => s.downLossPct) },
        ]}
      />
      <LineChart
        title="Banda (kbps)"
        unit="kbps"
        times={times}
        series={[
          { label: 'Envio', color: first, values: samples.map((s) => s.sendKbps) },
          { label: 'Recebimento', color: second, values: samples.map((s) => s.recvKbps) },
          {
            label: 'Subida estimada',
            color: third,
            values: samples.map((s) => s.availableOutKbps),
          },
        ]}
      />
    </div>
  );
}

/** Borda entre grupos de colunas; a primeira coluna já encosta na borda da Hora. */
function startsGroup(columns: readonly ReadingColumn[], index: number): boolean {
  return index > 0 && columns[index - 1]?.group !== columns[index]?.group;
}

const GROUP_EDGE = 'border-l border-l-[#34363a]';

// Fundo sólido em toda célula: as fixas (cabeçalho e Hora) cobrem o que rola
// por baixo, e o destaque da linha precisa pintar a célula, não a <tr>.
const ROW_BACKGROUND = 'bg-[#1a1a1a] group-hover:bg-[#25272a]';

function rowEdge(minuteBreak: boolean): string {
  return cx('border-t', minuteBreak ? 'border-t-[#3f3f3c]' : 'border-t-[#252525]');
}

function ValueCell({
  cell,
  column,
  groupStart,
  minuteBreak,
}: {
  cell: ReadingCell;
  column: ReadingColumn;
  groupStart: boolean;
  minuteBreak: boolean;
}): JSX.Element {
  const word = cell.mark ? MARK_WORD[cell.mark] : undefined;
  return (
    <td
      className={cx(
        'h-9 px-2.5 whitespace-nowrap md:h-[34px] md:px-3',
        rowEdge(minuteBreak),
        groupStart && GROUP_EDGE,
        column.align === 'right' ? 'text-right' : 'text-left',
        cell.mark === 'bad' ? 'bg-[#2e1d1d] group-hover:bg-[#3a2323]' : ROW_BACKGROUND,
        cell.muted ? 'text-[#858480]' : 'text-[#e8eaed]',
      )}
    >
      <span className="inline-flex items-center gap-1.5 md:gap-[7px]">
        {cell.mark && <MarkDot mark={cell.mark} />}
        <span>{cell.text}</span>
        {word && <span className="sr-only"> ({word})</span>}
      </span>
    </td>
  );
}

function SampleLine({
  row,
  columns,
}: {
  row: SampleRow;
  columns: readonly ReadingColumn[];
}): JSX.Element {
  return (
    <tr className="group">
      <th
        scope="row"
        className={cx(
          'sticky left-0 z-10 h-9 border-r border-r-[#3a3a3a] px-2.5 text-left whitespace-nowrap md:h-[34px] md:px-3.5',
          rowEdge(row.minuteBreak),
          ROW_BACKGROUND,
          row.minuteStart ? 'font-medium text-[#e8eaed]' : 'font-normal text-[#9aa0a6]',
        )}
      >
        <time dateTime={row.at}>{formatClock(row.at)}</time>
      </th>
      {columns.map((column, i) => (
        <ValueCell
          key={column.key}
          cell={row.cells[i] ?? { text: '—', mark: null, muted: true }}
          column={column}
          groupStart={startsGroup(columns, i)}
          minuteBreak={row.minuteBreak}
        />
      ))}
    </tr>
  );
}

function EventLine({ row, span }: { row: EventRow; span: number }): JSX.Element {
  return (
    <tr>
      <td
        colSpan={span}
        className={cx(
          'h-8 p-0',
          rowEdge(row.minuteBreak),
          row.drop ? 'bg-[#2a1c1c]' : 'bg-[#18202c]',
        )}
      >
        {/* Fixo à esquerda e da largura da caixa (100cqw): o texto continua à
            vista com a tabela rolada para o lado, e quebra linha no celular em
            vez de sumir pela direita. */}
        <div className="sticky left-0 flex max-w-[100cqw] items-center gap-2.5 px-2.5 py-1.5 text-[12.5px] md:gap-3 md:px-3.5">
          <time
            dateTime={row.at}
            className={cx(
              'w-[58px] shrink-0 md:w-16',
              row.drop ? 'text-[#f28b82]' : 'text-[#8ab4f8]',
            )}
          >
            {formatClock(row.at)}
          </time>
          <span
            className={cx(
              'shrink-0 rounded border px-1.5 py-px text-[10.5px] font-semibold tracking-[0.06em] uppercase',
              row.drop ? 'border-[#6b3532] text-[#f28b82]' : 'border-[#34507a] text-[#8ab4f8]',
            )}
          >
            {row.drop ? 'queda' : 'evento'}
          </span>
          <span
            className={cx('min-w-0 break-words', row.drop ? 'text-[#f2c9c6]' : 'text-[#c9d7f2]')}
          >
            {row.text}
          </span>
        </div>
      </td>
    </tr>
  );
}

const HEADER = 'bg-[#232427] whitespace-nowrap';
// A sombra embaixo do cabeçalho separa o que está fixo do que rola.
const HEADER_SHADOW = 'shadow-[0_8px_10px_-8px_rgba(0,0,0,0.7)]';

function Table({
  columns,
  rows,
}: {
  columns: readonly ReadingColumn[];
  rows: ReturnType<typeof arrangeRows>;
}): JSX.Element {
  const groups = READING_GROUPS.map((g) => ({
    ...g,
    span: columns.filter((c) => c.group === g.key).length,
  })).filter((g) => g.span > 0);

  return (
    // A caixa rola nos dois eixos. Tem de ser ela, e não o <main> do
    // SidebarLayout: com um wrapper só de overflow-x, o sticky do cabeçalho
    // gruda nesse wrapper, que não rola na vertical, e some junto com a página.
    // @container: o texto dos eventos usa a largura desta caixa (cqw).
    <div
      role="region"
      aria-label="Tabela de leituras, rolável"
      tabIndex={0}
      className={cx(
        'custom-scrollbar @container max-h-[min(70vh,640px)] overflow-auto overscroll-contain rounded-xl border border-[#333] bg-[#1a1a1a]',
        FOCUS,
      )}
    >
      {/* border-separate: com collapse, as bordas das células fixas ficam
          para trás quando a tabela rola. */}
      <table className="w-max min-w-full border-separate border-spacing-0 text-[13px] tabular-nums">
        <caption className="sr-only">Leituras</caption>
        <colgroup>
          <col />
        </colgroup>
        {groups.map((g) => (
          <colgroup key={g.key} span={g.span} />
        ))}
        <thead>
          <tr>
            <th
              scope="col"
              rowSpan={2}
              title={HOUR_TIP}
              className={cx(
                HEADER,
                HEADER_SHADOW,
                'sticky top-0 left-0 z-30 w-[78px] cursor-help border-r border-b border-r-[#3a3a3a] border-b-[#46484c] px-2.5 pb-3 text-left align-bottom text-xs font-medium text-[#e8eaed] md:w-[92px] md:px-3.5 md:text-[12.5px]',
              )}
            >
              Hora
            </th>
            {groups.map((g, i) => (
              <th
                key={g.key}
                scope="colgroup"
                colSpan={g.span}
                className={cx(
                  HEADER,
                  'sticky top-0 z-20 h-7 border-b border-b-[#34363a] px-2.5 py-0 text-left text-[10.5px] leading-none font-semibold tracking-[0.07em] text-[#bdc1c6] uppercase md:px-3 md:text-[11px]',
                  i > 0 && GROUP_EDGE,
                )}
              >
                {g.label}
              </th>
            ))}
          </tr>
          <tr>
            {columns.map((c, i) => (
              <th
                key={c.key}
                scope="col"
                title={c.tip}
                style={{ minWidth: c.minWidth }}
                className={cx(
                  HEADER,
                  HEADER_SHADOW,
                  'sticky top-7 z-20 h-11 cursor-help border-b border-b-[#46484c] px-2.5 py-0 align-middle text-xs font-medium text-[#e8eaed] md:h-[46px] md:px-3 md:text-[12.5px]',
                  c.align === 'right' ? 'text-right' : 'text-left',
                  startsGroup(columns, i) && GROUP_EDGE,
                )}
              >
                <span className="block">{c.label}</span>
                {/* Sem unidade, o espaço segura a altura das duas linhas e os
                    nomes ficam alinhados. A unidade visível sai do nome
                    acessível, que a recebe inteira entre parênteses:
                    "Latência (ms)". */}
                <span
                  aria-hidden="true"
                  className="mt-0.5 block text-[10.5px] font-normal text-[#898781] md:text-[11px]"
                >
                  {c.unit ?? ' '}
                </span>
                {c.unit && <span className="sr-only"> ({c.unit})</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + 1} className="px-3.5 py-6 text-center text-[#9aa0a6]">
                Nenhuma leitura com alerta nas colunas à mostra.
              </td>
            </tr>
          ) : (
            rows.map((row) =>
              row.kind === 'event' ? (
                <EventLine key={row.key} row={row} span={columns.length + 1} />
              ) : (
                <SampleLine key={row.key} row={row} columns={columns} />
              ),
            )
          )}
        </tbody>
      </table>
    </div>
  );
}

function Legend(): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#9aa0a6]">
      <span className="inline-flex items-center gap-1.5">
        <MarkDot mark="warn" />
        atenção
      </span>
      <span className="inline-flex items-center gap-1.5">
        <MarkDot mark="bad" />
        ruim
      </span>
      <span>
        <span className="text-[#858480]">0</span> e <span className="text-[#858480]">—</span> ficam
        apagados
      </span>
      {/* O title não aparece num toque: no celular a dica mentiria. */}
      <span className="hidden pointer-fine:inline">
        Passe o mouse num cabeçalho para ver o que a coluna mede e os limites
      </span>
    </div>
  );
}

const HEADING = 'text-sm font-medium tracking-wide text-gray-400 uppercase';

/**
 * As leituras de uma pessoa: a tabela, com os eventos da linha do tempo no
 * meio, ou os gráficos. `emptyMessage` é o recado quando não há leitura — quem
 * chama sabe se é retenção, se a pessoa acabou de entrar ou se nunca mandou nada.
 */
export function ReadingsSection({
  samples,
  events,
  emptyMessage,
}: {
  samples: SampleView[];
  events: TimelineEvent[];
  emptyMessage: string;
}): JSX.Element {
  const headingId = useId();
  const columnsLabelId = useId();
  const [view, setView] = useState<View>('tabela');
  const [hidden, setHidden] = useState<ReadonlySet<GroupKey>>(() => new Set());
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [newestFirst, setNewestFirst] = useState(false);

  const columns = useMemo(() => READING_COLUMNS.filter((c) => !hidden.has(c.group)), [hidden]);
  const all = useMemo(() => readingRows(samples, events, columns), [samples, events, columns]);
  const rows = useMemo(
    () => arrangeRows(all, { onlyAlerts, newestFirst }),
    [all, onlyAlerts, newestFirst],
  );
  const alerts = all.filter((r) => r.kind === 'sample' && r.alert).length;
  const visibleGroups = READING_GROUPS.length - hidden.size;

  function toggleGroup(key: GroupKey): void {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else if (READING_GROUPS.length - next.size > 1) next.add(key);
      return next;
    });
  }

  const hasSamples = samples.length > 0;

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
          <h2 id={headingId} className={HEADING}>
            Leituras
          </h2>
          {hasSamples && (
            <span className="text-[13px] text-[#898781]">
              {countLabel(samples.length, view === 'tabela' && onlyAlerts ? alerts : null)}
            </span>
          )}
        </div>
        {hasSamples && <ViewSwitch view={view} onChange={setView} />}
      </div>

      {!hasSamples ? (
        <div className="rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-6 text-center text-sm text-gray-400">
          {emptyMessage}
        </div>
      ) : view === 'graficos' ? (
        <Charts samples={samples} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div
              role="group"
              aria-labelledby={columnsLabelId}
              className="flex flex-wrap items-center gap-2"
            >
              <span id={columnsLabelId} className="mr-0.5 text-[13px] text-[#898781]">
                Colunas
              </span>
              {READING_GROUPS.map((g) => {
                const shown = !hidden.has(g.key);
                return (
                  <Toggle
                    key={g.key}
                    pressed={shown}
                    locked={shown && visibleGroups === 1}
                    onClick={() => toggleGroup(g.key)}
                  >
                    {g.label}
                  </Toggle>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Toggle pressed={onlyAlerts} onClick={() => setOnlyAlerts((v) => !v)}>
                Só com alerta
              </Toggle>
              <Toggle pressed={newestFirst} onClick={() => setNewestFirst((v) => !v)}>
                Mais recentes primeiro
              </Toggle>
            </div>
          </div>
          <Legend />
          <Table columns={columns} rows={rows} />
        </>
      )}
    </section>
  );
}
