import { useEffect, useState, type JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  fetchHistory,
  fetchActiveRooms,
  type HistoryParticipation,
  type LivePerson,
  type HistoryMeeting,
  type LiveRoom,
} from './api';

const POLL_INTERVAL_MS = 5000;

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function dateAndTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Indicator({
  name,
  label,
  active,
  symbol,
}: {
  name: string;
  label: string;
  active: boolean;
  symbol: string;
}): JSX.Element {
  return (
    <span aria-label={`${name}: ${label}`} className={active ? 'text-[#81c995]' : 'text-[#5f6368]'}>
      {symbol}
    </span>
  );
}

function NameWithOrigin({ person }: { person: { name: string; isGuest: boolean } }): JSX.Element {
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

function LiveRow({ person }: { person: LivePerson }): JSX.Element {
  return (
    <li className="flex items-center justify-between py-1.5">
      <NameWithOrigin person={person} />
      <span className="flex gap-2.5 text-sm">
        <Indicator
          name={person.name}
          label={person.camera ? 'câmera ligada' : 'câmera desligada'}
          active={person.camera}
          symbol="📹"
        />
        <Indicator
          name={person.name}
          label={person.microphone ? 'microfone aberto' : 'microfone mudo'}
          active={person.microphone}
          symbol="🎤"
        />
        <Indicator
          name={person.name}
          label={person.screen ? 'compartilhando tela' : 'sem compartilhar tela'}
          active={person.screen}
          symbol="🖥"
        />
      </span>
    </li>
  );
}

function HistoryRow({ p }: { p: HistoryParticipation }): JSX.Element {
  return (
    <li className="flex items-center justify-between py-1.5 text-sm">
      <NameWithOrigin person={p} />
      <span className="flex items-center gap-2 text-[#9aa0a6]">
        <span>
          {time(p.joinedAt)}–{p.leftAt ? time(p.leftAt) : '…'}
        </span>
        {p.durationMinutes !== null && <span>{`${p.durationMinutes} min`}</span>}
        {p.closedBy === 'RECONCILED' && (
          <span
            title="saída inferida — o evento de saída nunca chegou"
            className="rounded bg-[#3c4043] px-1.5 text-[10px] text-[#9aa0a6]"
          >
            inferido
          </span>
        )}
      </span>
    </li>
  );
}

function LiveRoomCard({
  room,
  onWatch,
}: {
  room: LiveRoom;
  onWatch: (slug: string) => void;
}): JSX.Element {
  return (
    <article className="rounded-xl border border-[#3c4043] bg-[#2a2b2e] p-5">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 font-mono text-[#e8eaed]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#81c995]" aria-hidden="true" />
          {room.name}
        </h3>
        <div className="flex items-center gap-3">
          <span className="flex gap-2 text-sm text-[#9aa0a6]">
            <span>{`${room.participants} ${room.participants === 1 ? 'pessoa' : 'pessoas'}`}</span>
            {room.observers > 0 && (
              <span className="text-[#fdd663]" title="admins observando em silêncio">
                {`👁 ${room.observers}`}
              </span>
            )}
            <span>desde {time(room.since)}</span>
          </span>
          <button
            type="button"
            onClick={() => onWatch(room.name)}
            className="shrink-0 rounded-full bg-[#3c4043] px-3 py-1.5 text-xs font-medium text-[#e8eaed] transition hover:bg-[#5f6368] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
          >
            Assistir em silêncio
          </button>
        </div>
      </header>
      <ul className="divide-y divide-[#3c4043]">
        {room.people.map((p) => (
          <LiveRow key={p.identity} person={p} />
        ))}
      </ul>
    </article>
  );
}

function HistoryCard({ meeting }: { meeting: HistoryMeeting }): JSX.Element {
  return (
    <article className="rounded-xl border border-[#3c4043] bg-[#2a2b2e] p-5">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-mono text-[#e8eaed]">{meeting.room}</h3>
        <span className="flex gap-2 text-sm text-[#9aa0a6]">
          <span>{dateAndTime(meeting.startedAt)}</span>
          {meeting.durationMinutes !== null && <span>{`${meeting.durationMinutes} min`}</span>}
          <span>{`pico de ${meeting.peakParticipants}`}</span>
        </span>
      </header>
      <ul className="divide-y divide-[#3c4043]">
        {meeting.participations.map((p) => (
          <HistoryRow key={`${p.identity}-${p.joinedAt}`} p={p} />
        ))}
      </ul>
    </article>
  );
}

export function DashboardPage(): JSX.Element {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [history, setHistory] = useState<HistoryMeeting[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function refresh(): Promise<void> {
      try {
        const [live, past] = await Promise.all([fetchActiveRooms(), fetchHistory()]);
        if (!active) return;
        setRooms(live);
        setHistory(past);
        setError(null);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }

    void refresh();
    // Polling: monitoramento não é tempo real crítico, e uma linha de código
    // vale mais que um subsistema de streaming para o caso.
    const timer = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#202124]">
      <header className="flex items-center justify-between border-b border-[#3c4043] px-6 py-4">
        <div className="flex items-baseline gap-3">
          <Link to="/" className="text-xl font-medium text-[#e8eaed]">
            Meet
          </Link>
          <span className="text-sm text-[#9aa0a6]">Painel</span>
        </div>
        <Link
          to="/"
          className="rounded-full px-3 py-1.5 text-sm text-[#9aa0a6] transition hover:bg-white/5 hover:text-[#e8eaed]"
        >
          Voltar
        </Link>
      </header>

      <main className="mx-auto max-w-3xl space-y-10 px-6 py-10">
        <p className="text-sm text-[#9aa0a6]">
          Somente leitura. O painel lê metadados do servidor e não entra nas reuniões.
        </p>

        {error && <p className="text-[#f28b82]">{error}</p>}

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-[#9aa0a6] uppercase">
            Agora
            {rooms.length > 0 && (
              <span className="rounded-full bg-[#3c4043] px-2 text-xs text-[#e8eaed]">
                {rooms.length}
              </span>
            )}
          </h2>
          {rooms.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#3c4043] p-6 text-[#9aa0a6]">
              Nenhuma reunião em andamento.
            </p>
          ) : (
            rooms.map((r) => (
              <LiveRoomCard key={r.sid} room={r} onWatch={(slug) => navigate(`/watch/${slug}`)} />
            ))
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-medium tracking-wide text-[#9aa0a6] uppercase">Histórico</h2>
          {history.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#3c4043] p-6 text-[#9aa0a6]">
              Nenhuma reunião registrada ainda.
            </p>
          ) : (
            history.map((m) => <HistoryCard key={m.id} meeting={m} />)
          )}
        </section>
      </main>
    </div>
  );
}
