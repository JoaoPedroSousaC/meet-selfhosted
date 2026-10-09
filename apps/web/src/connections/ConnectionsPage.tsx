import { Fragment, useEffect, useState, type JSX } from 'react';
import type { ConnectionStatus } from '@meet/shared';
import { SidebarLayout } from '../App';
import { NameWithOrigin } from '../dashboard/DashboardPage';
import {
  fetchJoinFailures,
  fetchLiveConnections,
  type JoinFailureView,
  type LiveConnectionRoom,
} from './api';
import {
  JOIN_FAILURE_REASON,
  STATUS_COLOR,
  clientLabel,
  formatAgo,
  formatClock,
  formatDuration,
  formatHourMinute,
} from './format';
import { countStatuses, statusCount } from './live';
import { BUTTON, Dot, LiveRoomCard } from './LiveRoomCard';

const POLL_INTERVAL_MS = 5000;
const PAUSED_DOT = '#5f6368';

/** O que o resumo do topo conta: só o que é problema de conexão. */
const SUMMARY_STATUSES: readonly ConnectionStatus[] = ['caiu', 'segundo-plano', 'instavel'];

/**
 * Há quanto tempo veio a última lista boa. Conta sozinho, a cada segundo, sem
 * redesenhar as tabelas; e só a partir de uma atualização que deu certo — se a
 * API cair, o número cresce e denuncia que a tela está velha.
 */
function Freshness({
  updatedAt,
  pausedAt,
}: {
  updatedAt: string | null;
  pausedAt: string | null;
}): JSX.Element | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (pausedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pausedAt]);

  const text = pausedAt
    ? `Pausado às ${formatClock(pausedAt)}`
    : updatedAt
      ? `Atualizado há ${formatAgo(updatedAt, now)}`
      : null;
  if (!text) return null;

  return (
    <span className="inline-flex items-center gap-2">
      <Dot color={pausedAt ? PAUSED_DOT : STATUS_COLOR.boa} />
      {text}
    </span>
  );
}

function Summary({
  rooms,
  onlyProblems,
  onToggle,
}: {
  rooms: LiveConnectionRoom[];
  onlyProblems: boolean;
  onToggle: () => void;
}): JSX.Element {
  const people = rooms.flatMap((room) => room.people);
  const problems = countStatuses(people).filter(({ status }) => SUMMARY_STATUSES.includes(status));
  const parts: Array<{ key: string; text: string; color?: string }> = [
    {
      key: 'reunioes',
      text: `${rooms.length} ${rooms.length === 1 ? 'reunião' : 'reuniões'} agora`,
    },
    { key: 'pessoas', text: `${people.length} ${people.length === 1 ? 'pessoa' : 'pessoas'}` },
    ...problems.map(({ status, count }) => ({
      key: status,
      text: statusCount(status, count),
      color: STATUS_COLOR[status],
    })),
  ];

  return (
    <section aria-label="Resumo" className="flex flex-wrap items-center justify-between gap-3">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-sm text-[#e8eaed]">
        {parts.map((part, i) => (
          <Fragment key={part.key}>
            {i > 0 && <span className="text-[#5f6368]">{' · '}</span>}
            <span className="inline-flex items-center gap-1.5">
              {part.color && <Dot color={part.color} />}
              {part.text}
            </span>
          </Fragment>
        ))}
      </p>
      <button
        type="button"
        aria-pressed={onlyProblems}
        onClick={onToggle}
        className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none ${
          onlyProblems
            ? 'border-[#3d5a8a] bg-[#22314a] text-[#e8eaed]'
            : 'border-[#3a3a3a] text-[#bdc1c6] hover:border-[#5f6368] hover:text-[#e8eaed]'
        }`}
      >
        {onlyProblems && (
          <span aria-hidden="true" className="text-xs text-[#8ab4f8]">
            ✓
          </span>
        )}
        Só com problema
      </button>
    </section>
  );
}

function JoinFailures({ failures }: { failures: JoinFailureView[] }): JSX.Element {
  return (
    <section
      aria-labelledby="falhas-ao-entrar"
      className="rounded-xl border border-[#333] bg-[#1a1a1a] p-5"
    >
      <header className="mb-3 flex flex-col gap-1">
        <h2 id="falhas-ao-entrar" className="text-[#e8eaed]">
          Não conseguiram entrar · últimas 24 h
        </h2>
        <p className="text-sm text-gray-400">
          Chegaram até a API, mas não ao servidor de vídeo. Muitas falhas da mesma rede costumam ser
          firewall ou VPN.
        </p>
      </header>
      <ol className="divide-y divide-[#333]">
        {failures.map((failure) => {
          const details = [
            clientLabel(failure.client),
            failure.network ? `rede ${failure.network}` : null,
            failure.online === false ? 'navegador sem rede' : null,
          ].filter((part): part is string => part !== null);

          return (
            <li key={failure.id} className="flex flex-wrap gap-x-4 gap-y-1 py-2.5 text-sm">
              <time dateTime={failure.at} className="w-12 shrink-0 text-gray-400 tabular-nums">
                {formatHourMinute(failure.at)}
              </time>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2">
                  <NameWithOrigin person={failure} />
                  <span className="font-mono text-xs text-gray-400">{failure.roomName}</span>
                </span>
                <span className="block text-[#e8eaed]">
                  {JOIN_FAILURE_REASON[failure.reason] ?? failure.reason}
                  {failure.elapsedMs !== null &&
                    ` · desistiu depois de ${formatDuration(failure.elapsedMs)}`}
                </span>
                {details.length > 0 && (
                  <span className="block text-xs text-gray-400">{details.join(' · ')}</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function ConnectionsPage(): JSX.Element {
  const [rooms, setRooms] = useState<LiveConnectionRoom[] | null>(null);
  const [failures, setFailures] = useState<JoinFailureView[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** O instante da lista na tela: o "sem reporte há" é medido contra ele. */
  const [now, setNow] = useState(() => Date.now());
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [pausedAt, setPausedAt] = useState<string | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const paused = pausedAt !== null;

  useEffect(() => {
    // Pausado, a lista fica parada para ser lida com calma: nada de pedir
    // outra nem de reordenar as linhas.
    if (paused) return;
    let active = true;

    async function refresh(): Promise<void> {
      try {
        // As falhas são um complemento: se só elas falharem, o ao vivo segue
        // na tela com a última lista que chegou.
        const [live, failed] = await Promise.all([
          fetchLiveConnections(),
          fetchJoinFailures().catch(() => null),
        ]);
        if (!active) return;
        setRooms(live);
        if (failed) setFailures(failed);
        setNow(Date.now());
        setUpdatedAt(new Date().toISOString());
        setError(null);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }

    // Ao retomar, atualiza na hora: quem pausou quer ver o agora, não esperar 5 s.
    void refresh();
    // Polling, como no painel: a telemetria chega a cada 10 s, então 5 s de
    // intervalo já mostra tudo o que há para mostrar.
    const timer = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [paused]);

  return (
    <SidebarLayout>
      <div className="mx-auto max-w-[1240px] space-y-6 px-4 py-6 md:space-y-7 md:px-10 md:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl font-medium text-[#e8eaed]">Conexões</h1>
            <p className="text-sm text-[#9aa0a6]">
              A conexão de quem está em reunião agora. Problemas aparecem primeiro; clique numa
              pessoa para ver a linha do tempo.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[13px] text-[#9aa0a6]">
            <Freshness updatedAt={updatedAt} pausedAt={pausedAt} />
            {/* Sem aria-pressed: o rótulo já diz o estado, e os dois juntos
                fariam o leitor de tela anunciar "Retomar, pressionado". */}
            <button
              type="button"
              onClick={() => setPausedAt(paused ? null : new Date().toISOString())}
              className={BUTTON}
            >
              {paused ? 'Retomar' : 'Pausar'}
            </button>
          </div>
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

        {rooms !== null && rooms.length > 0 && (
          <Summary
            rooms={rooms}
            onlyProblems={onlyProblems}
            onToggle={() => setOnlyProblems((on) => !on)}
          />
        )}

        {rooms?.map((room) => (
          <LiveRoomCard key={room.sid} room={room} now={now} onlyProblems={onlyProblems} />
        ))}

        {failures.length > 0 && <JoinFailures failures={failures} />}
      </div>
    </SidebarLayout>
  );
}
