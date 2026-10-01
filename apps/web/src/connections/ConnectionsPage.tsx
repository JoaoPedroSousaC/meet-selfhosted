import { useEffect, useState, type JSX } from 'react';
import { Link } from 'react-router-dom';
import { SidebarLayout } from '../App';
import { NameWithOrigin } from '../dashboard/DashboardPage';
import {
  detailPath,
  meetingPath,
  fetchLiveConnections,
  type LiveConnection,
  type LiveConnectionRoom,
} from './api';
import {
  STATUS_COLOR,
  STATUS_LABEL,
  clientLabel,
  formatAgo,
  formatKbps,
  formatMs,
  formatPercent,
} from './format';

const POLL_INTERVAL_MS = 5000;

const COLUMNS = [
  'Pessoa',
  'Status',
  'Latência',
  'Perda',
  'Envio / Receb.',
  'Microfone',
  'Câmera',
  'Quedas',
];

function Status({ person, now }: { person: LiveConnection; now: number }): JSX.Element {
  const ago = person.status === 'caiu' ? formatAgo(person.lastReportAt, now) : null;
  return (
    <span className="flex flex-col gap-0.5">
      <span className="flex items-center gap-2 text-[#e8eaed]">
        <span
          aria-hidden="true"
          className="inline-block h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: STATUS_COLOR[person.status] }}
        />
        {STATUS_LABEL[person.status]}
      </span>
      {ago && <span className="text-xs text-gray-400">{`sem reporte há ${ago}`}</span>}
    </span>
  );
}

function PersonRow({
  roomSid,
  person,
  now,
}: {
  roomSid: string;
  person: LiveConnection;
  now: number;
}): JSX.Element {
  const sample = person.sample;
  const client = clientLabel(person.client);

  return (
    <tr className="border-t border-[#333] align-top">
      <td className="py-2.5 pr-4">
        <Link
          to={detailPath(roomSid, person.identity)}
          className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
        >
          <NameWithOrigin person={person} />
        </Link>
        {client && <div className="text-xs text-gray-400">{client}</div>}
      </td>
      <td className="py-2.5 pr-4">
        <Status person={person} now={now} />
      </td>
      <td className="py-2.5 pr-4 tabular-nums text-[#e8eaed]">{formatMs(sample?.rttMs ?? null)}</td>
      <td className="py-2.5 pr-4 tabular-nums text-[#e8eaed]">
        {sample
          ? `↑ ${formatPercent(sample.upLossPct)} · ↓ ${formatPercent(sample.downLossPct)}`
          : '—'}
      </td>
      <td className="py-2.5 pr-4 tabular-nums text-[#e8eaed]">
        {sample ? `↑ ${formatKbps(sample.sendKbps)} · ↓ ${formatKbps(sample.recvKbps)}` : '—'}
      </td>
      <td className="max-w-48 py-2.5 pr-4 break-words text-[#e8eaed]">
        {person.devices.microphone ?? '—'}
      </td>
      <td className="max-w-48 py-2.5 pr-4 break-words text-[#e8eaed]">
        {person.devices.camera ?? '—'}
      </td>
      <td className="py-2.5 tabular-nums text-[#e8eaed]">{person.drops}</td>
    </tr>
  );
}

function RoomCard({ room, now }: { room: LiveConnectionRoom; now: number }): JSX.Element {
  return (
    <article className="rounded-xl border border-[#333] bg-[#1a1a1a] p-5">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-mono text-[#e8eaed]">
          <Link
            to={meetingPath(room.sid)}
            title="Ver a reunião inteira"
            className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
          >
            {room.name}
          </Link>
        </h2>
        <span className="text-sm text-gray-400">
          {`${room.people.length} ${room.people.length === 1 ? 'pessoa' : 'pessoas'}`}
        </span>
      </header>
      {/* A tabela é larga por natureza; em tela estreita ela rola dentro do
          cartão em vez de espremer as colunas até ficarem ilegíveis. */}
      <div className="custom-scrollbar overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="text-xs tracking-wide text-gray-400 uppercase">
              {COLUMNS.map((column) => (
                <th key={column} scope="col" className="pb-2 pr-4 font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {room.people.map((person) => (
              <PersonRow key={person.identity} roomSid={room.sid} person={person} now={now} />
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

export function ConnectionsPage(): JSX.Element {
  const [rooms, setRooms] = useState<LiveConnectionRoom[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;

    async function refresh(): Promise<void> {
      try {
        const live = await fetchLiveConnections();
        if (!active) return;
        setRooms(live);
        setNow(Date.now());
        setError(null);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }

    void refresh();
    // Polling, como no painel: a telemetria chega a cada 10 s, então 5 s de
    // intervalo já mostra tudo o que há para mostrar.
    const timer = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <SidebarLayout>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-8 md:py-12">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-medium text-[#e8eaed]">Conexões</h1>
          <p className="text-sm text-gray-400">
            A conexão e os aparelhos de quem está em reunião agora. Clique numa pessoa para ver a
            linha do tempo dela.
          </p>
        </header>

        {error && (
          <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {rooms === null && !error && <p className="text-gray-400">Carregando…</p>}

        {rooms !== null && rooms.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-8 text-center text-gray-400">
            Nenhuma reunião em andamento.
          </div>
        )}

        {rooms?.map((room) => <RoomCard key={room.sid} room={room} now={now} />)}
      </div>
    </SidebarLayout>
  );
}
