import { useEffect, useState, type JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SidebarLayout } from '../App';
import {
  fetchHistory,
  fetchActiveRooms,
  type HistoryParticipation,
  type LivePerson,
  type HistoryMeeting,
  type LiveRoom,
} from './api';
import { detailPath, meetingPath } from '../connections/api';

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
  icon,
}: {
  name: string;
  label: string;
  active: boolean;
  icon: JSX.Element;
}): JSX.Element {
  return (
    <span aria-label={`${name}: ${label}`} className={active ? 'text-green-500' : 'text-gray-600'}>
      {icon}
    </span>
  );
}

export function NameWithOrigin({ person }: { person: { name: string; isGuest: boolean } }): JSX.Element {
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
          icon={
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          }
        />
        <Indicator
          name={person.name}
          label={person.microphone ? 'microfone aberto' : 'microfone mudo'}
          active={person.microphone}
          icon={
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          }
        />
        <Indicator
          name={person.name}
          label={person.screen ? 'compartilhando tela' : 'sem compartilhar tela'}
          active={person.screen}
          icon={
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          }
        />
      </span>
    </li>
  );
}

function HistoryRow({ p, roomSid }: { p: HistoryParticipation; roomSid: string }): JSX.Element {
  return (
    <li className="flex items-center justify-between py-1.5 text-sm">
      <Link
        to={detailPath(roomSid, p.identity)}
        title="Ver a conexão e os aparelhos desta pessoa nesta reunião"
        className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <NameWithOrigin person={p} />
      </Link>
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
}: {
  room: LiveRoom;
}): JSX.Element {
  return (
    <article className="rounded-xl border border-[#333] bg-[#1a1a1a] p-5 transition hover:border-[#555]">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-3 border-b border-[#333] pb-4">
        <h3 className="flex items-center gap-2 font-mono text-[#e8eaed]">
          <span className="inline-block h-2 w-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" aria-hidden="true" />
          {room.name}
        </h3>
        <div className="flex items-center gap-3">
          <span className="flex gap-2 text-sm text-gray-400">
            <span>{`${room.participants} ${room.participants === 1 ? 'pessoa' : 'pessoas'}`}</span>
            {room.observers > 0 && (
              <span className="text-yellow-500 flex items-center gap-1" title="admins observando em silêncio">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-3.5 h-3.5">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                {room.observers}
              </span>
            )}
            <span>desde {time(room.since)}</span>
          </span>
          <Link
            to={`/watch/${room.name}`}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg bg-[#222] border border-[#444] px-3 py-1.5 text-xs font-medium text-[#e8eaed] transition hover:bg-[#333] focus-visible:outline-none"
          >
            Assistir silenciosamente
          </Link>
        </div>
      </header>
      <ul className="divide-y divide-[#333]">
        {room.people.map((p) => (
          <LiveRow key={p.identity} person={p} />
        ))}
      </ul>
    </article>
  );
}

function HistoryCard({ meeting }: { meeting: HistoryMeeting }): JSX.Element {
  return (
    <article className="rounded-xl border border-[#333] bg-[#1a1a1a] p-5 transition hover:border-[#555]">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-3 border-b border-[#333] pb-4">
        <h3 className="font-mono text-[#e8eaed]">
          <Link
            to={meetingPath(meeting.roomSid)}
            title="Ver a reunião inteira: quem caiu, quando, e se foi todo mundo junto"
            className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
          >
            {meeting.room}
          </Link>
        </h3>
        <span className="flex gap-2 text-sm text-gray-400">
          <span>{dateAndTime(meeting.startedAt)}</span>
          {meeting.durationMinutes !== null && <span>{`${meeting.durationMinutes} min`}</span>}
          <span>{`pico de ${meeting.peakParticipants}`}</span>
        </span>
      </header>
      <ul className="divide-y divide-[#333]">
        {meeting.participations.map((p) => (
          <HistoryRow key={`${p.identity}-${p.joinedAt}`} p={p} roomSid={meeting.roomSid} />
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

  const [roomFilter, setRoomFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const filteredHistory = history.filter((m) => {
    if (roomFilter && !m.room.toLowerCase().includes(roomFilter.toLowerCase())) {
      return false;
    }
    if (dateFilter) {
      const d = new Date(m.startedAt);
      const localDateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (localDateStr !== dateFilter) {
        return false;
      }
    }
    return true;
  });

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
    <SidebarLayout>
      <div className="mx-auto max-w-5xl px-4 md:px-8 py-8 md:py-12 space-y-8 md:space-y-10">
        <header className="flex flex-col gap-1 mb-2">
          <h1 className="text-3xl font-medium text-[#e8eaed]">Painel de Controle</h1>
          <p className="text-sm text-gray-400">
            Somente leitura. O painel lê metadados do servidor e não entra nas reuniões.
          </p>
        </header>

        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-4 text-red-400 text-sm">
            {error}
          </div>
        )}

        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-gray-400 uppercase">
            Agora
            {rooms.length > 0 && (
              <span className="rounded-full bg-blue-500/20 px-2.5 py-0.5 text-xs text-blue-400">
                {rooms.length}
              </span>
            )}
          </h2>
          {rooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-8 text-center text-gray-400">
              Nenhuma reunião em andamento.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {rooms.map((r) => (
                <LiveRoomCard key={r.sid} room={r} />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-sm font-medium tracking-wide text-gray-400 uppercase">Histórico</h2>
            
            <div className="flex flex-col sm:flex-row gap-2 items-center">
              <input 
                type="text" 
                placeholder="Buscar sala..." 
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                className="rounded-lg border border-[#444] bg-[#222] px-3 py-1.5 text-sm text-[#e8eaed] placeholder:text-gray-500 focus-visible:border-blue-500 focus-visible:outline-none transition w-full sm:w-48"
              />
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input 
                  type="date" 
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="rounded-lg border border-[#444] bg-[#222] px-3 py-1.5 text-sm text-[#e8eaed] focus-visible:border-blue-500 focus-visible:outline-none transition w-full sm:w-40"
                />
                {(roomFilter || dateFilter) && (
                  <button
                    onClick={() => {
                      setRoomFilter('');
                      setDateFilter('');
                    }}
                    title="Limpar filtros"
                    className="p-1.5 text-gray-500 hover:text-gray-300 transition"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>
          {filteredHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-8 text-center text-gray-400">
              {history.length === 0 ? 'Nenhuma reunião registrada ainda.' : 'Nenhuma reunião encontrada para estes filtros.'}
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredHistory.map((m) => <HistoryCard key={m.id} meeting={m} />)}
            </div>
          )}
        </section>
      </div>
    </SidebarLayout>
  );
}
