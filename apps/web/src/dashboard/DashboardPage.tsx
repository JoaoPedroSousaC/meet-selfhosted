import { useEffect, useState, type JSX, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SidebarLayout } from '../App';
import {
  detailPath,
  fetchLiveConnections,
  meetingPath,
  type LiveConnectionRoom,
} from '../connections/api';
import {
  fetchActiveRooms,
  fetchHistory,
  type HistoryMeeting,
  type HistoryParticipation,
  type LiveRoom,
} from './api';
import {
  countLabel,
  dayKey,
  dayLabel,
  devicesOf,
  dropsLabel,
  formatMinutes,
  matchesRoom,
  meetingHealthTag,
  mergeMeetings,
  peopleSummary,
  type Tone,
} from './format';
import { BUTTON_CLASS, LiveRoomCard } from './LiveRoomCard';

const POLL_INTERVAL_MS = 5000;

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ab4f8]';

const TONE_CLASS: Record<Tone, string> = {
  bad: 'bg-[#3a2020] text-[#f6c2be]',
  warn: 'bg-[#3a3020] text-[#f5dca8]',
  ok: 'bg-[#1f2622] text-[#a8c7b0]',
  muted: 'bg-[#232427] text-[#bdc1c6]',
};

const TAG_CLASS =
  'inline-flex min-h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[12.5px] whitespace-nowrap';

const EMPTY_CLASS =
  'rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-8 text-center text-[#9aa0a6]';

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function range(from: string, to: string | null): string {
  return `${time(from)}–${to ? time(to) : '…'}`;
}

export function NameWithOrigin({
  person,
}: {
  person: { name: string; isGuest: boolean };
}): JSX.Element {
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-[#e8eaed]">{person.name}</span>
      {person.isGuest && (
        <span
          title="convidado — nome não verificado"
          className="rounded bg-[#5f4b1f] px-1.5 text-[10px] font-medium text-[#fdd663]"
        >
          convidado
        </span>
      )}
    </span>
  );
}

function DesktopIcon({ size }: { size: number }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M4 6h16v10H4zM2 18h20v2H2z" fill="currentColor" />
    </svg>
  );
}

function PhoneIcon({ size }: { size: number }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M16 1H8a2 2 0 00-2 2v18a2 2 0 002 2h8a2 2 0 002-2V3a2 2 0 00-2-2zm0 18H8V5h8v14z"
        fill="currentColor"
      />
    </svg>
  );
}

/** O aparelho de uma entrada. Sem client_info não há o que desenhar: fica o espaço vazio. */
function Device({ mobile }: { mobile: boolean | null }): JSX.Element {
  if (mobile === null) return <span className="w-6 shrink-0" />;
  const label = mobile ? 'pelo celular' : 'pelo computador';
  return (
    <span title={label} className="inline-flex w-6 shrink-0 text-[#9aa0a6]">
      {mobile ? <PhoneIcon size={16} /> : <DesktopIcon size={16} />}
      <span className="sr-only">{label}</span>
    </span>
  );
}

function DevicesTag({
  participations,
}: {
  participations: HistoryParticipation[];
}): JSX.Element | null {
  const { desktop, mobile } = devicesOf(participations);
  // Reunião de antes da telemetria: nada a dizer, e um "0 · 0" mentiria.
  if (desktop + mobile === 0) return null;
  return (
    <span
      title={`${desktop} pelo computador · ${mobile} pelo celular`}
      className={`${TAG_CLASS} ${TONE_CLASS.muted} tabular-nums`}
    >
      <span className="inline-flex text-[#9aa0a6]">
        <DesktopIcon size={14} />
      </span>
      {desktop}
      <span className="sr-only"> pelo computador, </span>
      <span className="ml-1 inline-flex text-[#9aa0a6]">
        <PhoneIcon size={14} />
      </span>
      {mobile}
      <span className="sr-only"> pelo celular</span>
    </span>
  );
}

function ParticipantRow({ p, roomSid }: { p: HistoryParticipation; roomSid: string }): JSX.Element {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-[13.5px] md:min-h-10">
      <Device mobile={p.mobile} />
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <Link
          to={detailPath(roomSid, p.identity)}
          title="Ver a conexão e os aparelhos desta pessoa nesta reunião"
          className={`inline-flex min-h-11 items-center rounded hover:underline md:min-h-0 ${FOCUS_RING}`}
        >
          <NameWithOrigin person={p} />
        </Link>
        {p.closedBy === 'RECONCILED' && (
          <span
            title="saída inferida — o evento de saída nunca chegou"
            className="rounded bg-[#3c4043] px-1.5 text-[10.5px] text-[#bdc1c6]"
          >
            inferido
          </span>
        )}
      </span>
      <span
        title={
          p.durationMinutes === null ? undefined : `${formatMinutes(p.durationMinutes)} na reunião`
        }
        className="text-[12.5px] whitespace-nowrap text-[#9aa0a6] tabular-nums"
      >
        {range(p.joinedAt, p.leftAt)}
      </span>
      <span className={`${TAG_CLASS} ${TONE_CLASS[p.drops > 0 ? 'warn' : 'muted']}`}>
        {dropsLabel(p.drops)}
      </span>
    </li>
  );
}

function MeetingRow({
  meeting,
  open,
  onToggle,
}: {
  meeting: HistoryMeeting;
  open: boolean;
  onToggle: () => void;
}): JSX.Element {
  const health = meetingHealthTag(meeting.drops, meeting.collectiveDrops);
  const who = peopleSummary(meeting.participations);
  const listId = `participantes-${meeting.id}`;
  // Mesmo nome de sala, mesmo dia: o horário é o que separa as reuniões para
  // quem navega por leitor de tela.
  const which = `${meeting.title ?? meeting.room}, ${time(meeting.startedAt)}`;
  const duration =
    meeting.durationMinutes === null ? 'em andamento' : formatMinutes(meeting.durationMinutes);

  return (
    // Pela largura do cartão, não da tela: com a barra lateral aberta, uma tela
    // larga ainda deixa o cartão estreito demais para três colunas.
    <article className="grid grid-cols-1 gap-x-5 gap-y-1.5 px-4 py-3.5 @lg:grid-cols-[140px_minmax(0,1fr)] @lg:px-5 @lg:py-4 @4xl:grid-cols-[140px_minmax(0,1fr)_auto] @4xl:items-center">
      <div className="flex flex-col gap-0.5 tabular-nums">
        <span className="text-sm text-[#e8eaed]">{range(meeting.startedAt, meeting.endedAt)}</span>
        <span className="text-[12.5px] text-[#9aa0a6]">{`${duration} · pico de ${meeting.peakParticipants}`}</span>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <h4 className="text-[15px] font-normal">
          <Link
            to={meetingPath(meeting.roomSid)}
            title="Ver a reunião inteira: quem caiu, quando, e se foi todo mundo junto"
            className={`inline-flex min-h-11 flex-wrap items-center gap-x-2 md:items-baseline rounded text-[#e8eaed] hover:underline md:min-h-0 ${FOCUS_RING}`}
          >
            {meeting.title ? (
              <>
                <span>{meeting.title}</span>{' '}
                <span className="font-mono text-xs whitespace-nowrap text-[#898781]">
                  {meeting.room}
                </span>
              </>
            ) : (
              <span className="font-mono text-sm">{meeting.room}</span>
            )}
          </Link>
        </h4>
        <span className="truncate text-[13px] text-[#9aa0a6]">
          {who || 'sem participantes registrados'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 @lg:col-start-2 @4xl:col-start-auto @4xl:justify-end">
        <span className={`${TAG_CLASS} ${TONE_CLASS[health.tone]}`}>{health.label}</span>
        <DevicesTag participations={meeting.participations} />
        {meeting.participations.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={onToggle}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] px-3 text-[13px] text-[#8ab4f8] hover:bg-[#1e2633] md:min-h-9 ${FOCUS_RING}`}
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              aria-hidden="true"
              className={`motion-safe:transition-transform ${open ? 'rotate-180' : ''}`}
            >
              <path d="M7 10l5 5 5-5z" fill="currentColor" />
            </svg>
            {open ? 'Ocultar participantes' : 'Participantes'}
            <span className="sr-only"> de {which}</span>
          </button>
        )}
      </div>

      {open && (
        <ul
          id={listId}
          aria-label={`Participantes de ${which}`}
          className="col-span-full mt-1.5 border-t border-dashed border-[#2f3033] pt-1.5"
        >
          {meeting.participations.map((p) => (
            <ParticipantRow key={`${p.identity}-${p.joinedAt}`} p={p} roomSid={meeting.roomSid} />
          ))}
        </ul>
      )}
    </article>
  );
}

type Filters = { query: string; from: string; to: string; onlyDrops: boolean };

const NO_FILTERS: Filters = { query: '', from: '', to: '', onlyDrops: false };

type Day = { key: string; total: number; meetings: HistoryMeeting[] };

/**
 * Filtra no navegador o que já foi carregado. O intervalo de datas decide quais
 * dias aparecem; a busca e "só com quedas" decidem as reuniões dentro deles, e
 * o dia fica com a contagem inteira para não parecer que não houve reunião.
 */
function groupDays(meetings: HistoryMeeting[], filters: Filters): Day[] {
  const days: Day[] = [];
  for (const meeting of meetings) {
    const key = dayKey(meeting.startedAt);
    if (filters.from && key < filters.from) continue;
    if (filters.to && key > filters.to) continue;
    let day = days.at(-1);
    if (day?.key !== key) {
      day = { key, total: 0, meetings: [] };
      days.push(day);
    }
    day.total += 1;
    if (filters.onlyDrops && meeting.drops === 0) continue;
    if (!matchesRoom(meeting, filters.query)) continue;
    day.meetings.push(meeting);
  }
  return days;
}

const FIELD_CLASS = 'flex flex-col gap-1 text-xs text-[#9aa0a6]';
const INPUT_CLASS = `min-h-11 rounded-[10px] border border-[#3a3a3a] bg-[#1a1a1a] px-3 text-[13.5px] text-[#e8eaed] [color-scheme:dark] placeholder:text-[#898781] md:min-h-[38px] ${FOCUS_RING}`;

function HistoryFilters({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
}): JSX.Element {
  const active =
    filters.query !== '' || filters.from !== '' || filters.to !== '' || filters.onlyDrops;
  return (
    <form
      role="search"
      aria-label="Filtrar o histórico"
      onSubmit={(e) => e.preventDefault()}
      className="flex flex-wrap items-end gap-3"
    >
      <label className={`${FIELD_CLASS} min-w-0 flex-[1_1_220px]`}>
        Sala
        <input
          type="search"
          placeholder="Nome ou código"
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          className={INPUT_CLASS}
        />
      </label>
      <label className={`${FIELD_CLASS} flex-[1_1_140px] md:flex-none`}>
        De
        <input
          type="date"
          value={filters.from}
          max={filters.to || undefined}
          onChange={(e) => onChange({ ...filters, from: e.target.value })}
          className={INPUT_CLASS}
        />
      </label>
      <label className={`${FIELD_CLASS} flex-[1_1_140px] md:flex-none`}>
        Até
        <input
          type="date"
          value={filters.to}
          min={filters.from || undefined}
          onChange={(e) => onChange({ ...filters, to: e.target.value })}
          className={INPUT_CLASS}
        />
      </label>
      <button
        type="button"
        aria-pressed={filters.onlyDrops}
        onClick={() => onChange({ ...filters, onlyDrops: !filters.onlyDrops })}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] md:min-h-[38px] ${FOCUS_RING} ${
          filters.onlyDrops
            ? 'border-[#3d5a8a] bg-[#22314a] text-[#e8eaed]'
            : 'border-[#3a3a3a] bg-transparent text-[#bdc1c6] hover:border-[#5f6368] hover:text-[#e8eaed]'
        }`}
      >
        {filters.onlyDrops && (
          <span aria-hidden="true" className="text-xs text-[#8ab4f8]">
            ✓
          </span>
        )}
        Só com quedas
      </button>
      {active && (
        <button
          type="button"
          onClick={() => onChange(NO_FILTERS)}
          className={`inline-flex min-h-11 cursor-pointer items-center rounded-[10px] px-3 text-[13px] text-[#8ab4f8] hover:bg-[#1e2633] md:min-h-9 ${FOCUS_RING}`}
        >
          Limpar filtros
        </button>
      )}
    </form>
  );
}

function DayGroup({
  day,
  now,
  expanded,
  onToggle,
}: {
  day: Day;
  now: Date;
  expanded: ReadonlySet<string>;
  onToggle: (id: string) => void;
}): JSX.Element {
  const headingId = `dia-${day.key}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      {/* Fixo ao rolar: num dia cheio, a linha de baixo continua dizendo de que dia é. */}
      <h3
        id={headingId}
        className="sticky top-0 z-10 flex items-baseline gap-3 border-b border-[#2a2a2a] bg-[#111111] py-2.5 text-sm font-medium text-[#e8eaed]"
      >
        <span>{dayLabel(day.key, now)}</span>{' '}
        <span className="text-[12.5px] font-normal text-[#9aa0a6]">
          {countLabel(day.total, 'reunião', 'reuniões')}
        </span>
      </h3>
      <div className="@container divide-y divide-[#2a2a2a] rounded-[14px] border border-[#333] bg-[#1a1a1a]">
        {day.meetings.length === 0 ? (
          <p className="px-4 py-4 text-[13.5px] text-[#9aa0a6] md:px-5">
            Nenhuma reunião deste dia para estes filtros.
          </p>
        ) : (
          day.meetings.map((m) => (
            <MeetingRow
              key={m.id}
              meeting={m}
              open={expanded.has(m.id)}
              onToggle={() => onToggle(m.id)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function SectionTitle({ children }: { children: ReactNode }): JSX.Element {
  return (
    <h2 className="flex items-center gap-2.5 text-[13px] font-semibold tracking-[0.06em] text-[#9aa0a6] uppercase">
      {children}
    </h2>
  );
}

export function DashboardPage(): JSX.Element {
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  // null: a telemetria não respondeu, e os cartões saem sem a barra de saúde.
  const [connections, setConnections] = useState<LiveConnectionRoom[] | null>(null);
  const [meetings, setMeetings] = useState<HistoryMeeting[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [noOlder, setNoOlder] = useState(false);

  useEffect(() => {
    let active = true;

    async function refresh(): Promise<void> {
      try {
        const [live, recent] = await Promise.all([fetchActiveRooms(), fetchHistory()]);
        if (!active) return;
        setRooms(live);
        // Junta em vez de trocar: as páginas antigas que o admin carregou ficam.
        setMeetings((current) => mergeMeetings(current, recent));
        setLoaded(true);
        setError(null);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }

    // Separada das outras: a barra de saúde é um acréscimo, e uma falha da
    // telemetria não pode derrubar o painel nem virar mensagem de erro.
    async function refreshConnections(): Promise<void> {
      try {
        const found = await fetchLiveConnections();
        if (active) setConnections(Array.isArray(found) ? found : null);
      } catch {
        if (active) setConnections(null);
      }
    }

    void refresh();
    void refreshConnections();
    // Polling: monitoramento não é tempo real crítico, e uma linha de código
    // vale mais que um subsistema de streaming para o caso.
    const timer = setInterval(() => {
      void refresh();
      void refreshConnections();
    }, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function loadOlder(): Promise<void> {
    const oldest = meetings.at(-1);
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const page = await fetchHistory(oldest.startedAt);
      if (page.length === 0) setNoOlder(true);
      else setMeetings((current) => mergeMeetings(current, page));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingOlder(false);
    }
  }

  function toggle(id: string): void {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const now = new Date();
  const days = groupDays(meetings, filters);
  const shown = days.reduce((total, day) => total + day.meetings.length, 0);

  return (
    <SidebarLayout>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-4 pt-6 pb-12 md:gap-9 md:px-10 md:pt-10 md:pb-[72px]">
        <header className="flex flex-col gap-1.5">
          <h1 className="text-[30px] font-medium text-[#e8eaed]">Painel</h1>
          <p className="text-sm text-[#9aa0a6]">
            Somente leitura. O painel lê metadados do servidor e não entra nas reuniões.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400"
          >
            {error}
          </div>
        )}

        <section aria-label="Agora" className="flex flex-col gap-3.5">
          <SectionTitle>
            Agora
            {rooms.length > 0 && (
              <span className="rounded-full bg-[#22314a] px-2 py-px text-xs tracking-normal text-[#8ab4f8] normal-case">
                <span aria-hidden="true">{rooms.length}</span>
                <span className="sr-only">
                  {countLabel(rooms.length, 'reunião em andamento', 'reuniões em andamento')}
                </span>
              </span>
            )}
          </SectionTitle>
          {rooms.length === 0 ? (
            <div className={EMPTY_CLASS}>Nenhuma reunião em andamento.</div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-4">
              {rooms.map((room) => (
                <LiveRoomCard
                  key={room.sid}
                  room={room}
                  connection={connections?.find((c) => c.sid === room.sid)}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-label="Histórico" className="flex flex-col gap-3.5">
          <SectionTitle>Histórico</SectionTitle>
          <HistoryFilters filters={filters} onChange={setFilters} />

          {meetings.length === 0 ? (
            <div className={EMPTY_CLASS}>Nenhuma reunião registrada ainda.</div>
          ) : shown === 0 ? (
            <div className={EMPTY_CLASS}>Nenhuma reunião encontrada para estes filtros.</div>
          ) : (
            days.map((day) => (
              <DayGroup key={day.key} day={day} now={now} expanded={expanded} onToggle={toggle} />
            ))
          )}

          {loaded &&
            meetings.length > 0 &&
            (noOlder ? (
              <p className="self-center text-[13px] text-[#9aa0a6]">Não há reuniões anteriores.</p>
            ) : (
              <button
                type="button"
                onClick={() => void loadOlder()}
                disabled={loadingOlder}
                className={`${BUTTON_CLASS} min-h-11 cursor-pointer self-center px-[22px] disabled:cursor-wait disabled:opacity-60 md:min-h-11`}
              >
                {loadingOlder ? 'Carregando…' : 'Carregar dias anteriores'}
              </button>
            ))}
        </section>
      </div>
    </SidebarLayout>
  );
}
