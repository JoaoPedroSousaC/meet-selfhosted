import { useEffect, useState, type JSX } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SidebarLayout } from '../App';
import {
  detailPath,
  fetchMeeting,
  type IntervalView,
  type MeetingIncident,
  type MeetingLane,
  type MeetingTimeline,
} from './api';
import { formatClock, formatDuration, formatHourMinute } from './format';

const POLL_INTERVAL_MS = 5000;

/** Cores de estado: a mesma escala do status na tela ao vivo. */
const PRESENT = '#3c4043';
const DROP = '#d03b3b';
const UNSTABLE = '#fab219';

/** Folga em volta da queda coletiva para olhar o Grafana. */
const GRAFANA_MARGIN_MS = 60_000;

function span(i: IntervalView): number {
  return Date.parse(i.to) - Date.parse(i.from);
}

/** Posição e largura de um intervalo no eixo da reunião, em %. */
function placement(i: IntervalView, start: number, total: number): { left: string; width: string } {
  const from = Math.max(0, Date.parse(i.from) - start);
  const to = Math.min(total, Date.parse(i.to) - start);
  return {
    left: `${(from / total) * 100}%`,
    width: `${(Math.max(0, to - from) / total) * 100}%`,
  };
}

function describeInterval(kind: 'queda' | 'instável', i: IntervalView): string {
  return `${kind} das ${formatClock(i.from)} às ${formatClock(i.to)} (${formatDuration(span(i))})`;
}

function Tile({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-xl border border-[#333] bg-[#1a1a1a] p-4">
      <div className="text-xs text-gray-400">{label}</div>
      <div className="mt-1 text-xl font-semibold text-[#e8eaed]">{value}</div>
    </div>
  );
}

function Swatch({ color, label, band }: { color: string; label: string; band?: boolean }): JSX.Element {
  return (
    <span className="flex items-center gap-1.5 text-xs text-[#c3c2b7]">
      <span
        aria-hidden="true"
        className={`inline-block h-2.5 w-4 rounded-sm ${band ? 'border-x' : ''}`}
        style={
          band
            ? { backgroundColor: `${DROP}33`, borderColor: DROP }
            : { backgroundColor: color }
        }
      />
      {label}
    </span>
  );
}

function Segment({
  interval,
  color,
  label,
  start,
  total,
  thin,
}: {
  interval: IntervalView;
  color: string;
  label?: string;
  start: number;
  total: number;
  thin?: boolean;
}): JSX.Element {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
      className={`absolute rounded-sm ${thin ? 'top-1 bottom-1' : 'inset-y-0'}`}
      // min-width: uma queda de segundos numa reunião de uma hora ainda tem
      // que dar para ver.
      style={{ ...placement(interval, start, total), minWidth: '3px', backgroundColor: color }}
    />
  );
}

function LaneRow({
  lane,
  roomSid,
  start,
  total,
}: {
  lane: MeetingLane;
  roomSid: string;
  start: number;
  total: number;
}): JSX.Element {
  return (
    <li aria-label={lane.name} className="flex items-center gap-3">
      <Link
        to={detailPath(roomSid, lane.identity)}
        title={lane.name}
        className="flex w-36 shrink-0 items-center gap-1.5 rounded text-sm hover:underline focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        {/* Na coluna estreita só o nome trunca: a etiqueta de convidado é o
            que diz que o nome não foi verificado, e não pode sumir. */}
        <span className="min-w-0 truncate text-[#e8eaed]">{lane.name}</span>
        {lane.isGuest && (
          <span
            title="convidado — nome não verificado"
            className="shrink-0 rounded bg-[#5f4b1f] px-1.5 text-[10px] font-medium text-[#fdd663]"
          >
            convidado
          </span>
        )}
      </Link>
      <div className="relative h-6 flex-1">
        {lane.presence.map((p) => (
          <Segment key={`p-${p.from}`} interval={p} color={PRESENT} start={start} total={total} />
        ))}
        {lane.unstable.map((u) => (
          <Segment
            key={`u-${u.from}`}
            interval={u}
            color={UNSTABLE}
            label={describeInterval('instável', u)}
            start={start}
            total={total}
            thin
          />
        ))}
        {lane.drops.map((d) => (
          <Segment
            key={`d-${d.from}`}
            interval={d}
            color={DROP}
            label={describeInterval('queda', d)}
            start={start}
            total={total}
          />
        ))}
      </div>
    </li>
  );
}

function incidentText(incident: MeetingIncident): string {
  if (incident.kind === 'coletiva') {
    const names = incident.people.map((p) => p.name).join(', ');
    const from = new Date(Date.parse(incident.from) - GRAFANA_MARGIN_MS).toISOString();
    const to = new Date(Date.parse(incident.to) + GRAFANA_MARGIN_MS).toISOString();
    return (
      `queda coletiva: ${incident.people.length} de ${incident.present} pessoas (${names}). ` +
      `Provável problema no servidor ou na rede dele; confira o Grafana entre ` +
      `${formatHourMinute(from)} e ${formatHourMinute(to)}.`
    );
  }
  const who = incident.people[0]?.name ?? 'Alguém';
  return `${who} caiu por ${formatDuration(span(incident))}: problema na conexão da pessoa.`;
}

function Timeline({ meeting }: { meeting: MeetingTimeline }): JSX.Element {
  const start = Date.parse(meeting.startedAt);
  const end = Math.max(
    start + 1,
    meeting.endedAt ? Date.parse(meeting.endedAt) : Date.now(),
    ...meeting.lanes.flatMap((l) => l.presence.map((p) => Date.parse(p.to))),
  );
  const total = end - start;
  const middle = new Date(start + total / 2).toISOString();
  const collective = meeting.incidents.filter((i) => i.kind === 'coletiva');

  return (
    <section className="space-y-3 rounded-xl border border-[#333] bg-[#1a1a1a] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium tracking-wide text-gray-400 uppercase">
          Linha do tempo da reunião
        </h2>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <Swatch color={PRESENT} label="Presente" />
          <Swatch color={UNSTABLE} label="Instável" />
          <Swatch color={DROP} label="Queda" />
          <Swatch color={DROP} label="Queda coletiva" band />
        </span>
      </div>

      {/* Larga por natureza: em tela estreita rola dentro do cartão em vez de
          espremer as faixas até as quedas sumirem. */}
      <div className="custom-scrollbar overflow-x-auto">
        <div className="min-w-[640px]">
          <div className="relative">
            <ul className="space-y-2">
              {meeting.lanes.map((lane) => (
                <LaneRow
                  key={lane.identity}
                  lane={lane}
                  roomSid={meeting.roomSid}
                  start={start}
                  total={total}
                />
              ))}
            </ul>
            {/* As quedas coletivas cortam todas as faixas: é o que as torna
                visíveis de relance. Fica à direita da coluna de nomes. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 left-[9.75rem]">
              {collective.map((incident) => (
                <span
                  key={incident.from}
                  className="absolute inset-y-[-4px] border-x"
                  style={{
                    ...placement(incident, start, total),
                    minWidth: '3px',
                    backgroundColor: `${DROP}33`,
                    borderColor: DROP,
                  }}
                />
              ))}
            </div>
          </div>
          <div className="mt-2 ml-[9.75rem] flex justify-between text-xs text-[#898781] tabular-nums">
            <span>{formatHourMinute(meeting.startedAt)}</span>
            <span>{formatHourMinute(middle)}</span>
            <span>{formatHourMinute(new Date(end).toISOString())}</span>
          </div>
        </div>
      </div>

      <p className="text-xs text-gray-400">
        Quem não enviou telemetria aparece só com a presença. Clique num nome para ver o detalhe da
        pessoa.
      </p>
    </section>
  );
}

function Meeting({ meeting }: { meeting: MeetingTimeline }): JSX.Element {
  const drops = meeting.lanes.reduce((total, lane) => total + lane.drops.length, 0);
  const collective = meeting.incidents.filter((i) => i.kind === 'coletiva').length;
  const startedAt = new Date(meeting.startedAt);

  return (
    <>
      <header className="space-y-1">
        <h1 className="font-mono text-3xl text-[#e8eaed]">{meeting.roomName}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-gray-400">
          <span>
            {startedAt.toLocaleDateString('pt-BR')} · {formatHourMinute(meeting.startedAt)}
            {meeting.endedAt
              ? ` – ${formatHourMinute(meeting.endedAt)} (${formatDuration(
                  Date.parse(meeting.endedAt) - startedAt.getTime(),
                )})`
              : ''}
          </span>
          {meeting.live && (
            <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-xs text-green-400">
              em andamento
            </span>
          )}
        </p>
      </header>

      <section aria-label="Resumo" className="grid grid-cols-3 gap-3">
        <Tile label="Participantes" value={String(meeting.lanes.length)} />
        <Tile label="Quedas" value={String(drops)} />
        <Tile label="Quedas coletivas" value={String(collective)} />
      </section>

      <Timeline meeting={meeting} />

      <section className="space-y-3">
        <h2 className="text-sm font-medium tracking-wide text-gray-400 uppercase">Ocorrências</h2>
        {meeting.incidents.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhuma queda registrada nesta reunião.</p>
        ) : (
          <ol className="divide-y divide-[#333] rounded-xl border border-[#333] bg-[#1a1a1a] px-5">
            {meeting.incidents.map((incident) => (
              <li key={`${incident.kind}-${incident.from}`} className="flex gap-4 py-2.5 text-sm">
                <time dateTime={incident.from} className="shrink-0 text-gray-400 tabular-nums">
                  {formatClock(incident.from)}
                </time>
                <span className="flex items-start gap-2 text-[#e8eaed]">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: incident.kind === 'coletiva' ? DROP : UNSTABLE }}
                  />
                  <span>{incidentText(incident)}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

export function MeetingPage(): JSX.Element {
  const { roomSid = '' } = useParams();
  const [meeting, setMeeting] = useState<MeetingTimeline | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh(): Promise<void> {
      try {
        const found = await fetchMeeting(roomSid);
        if (!active) return;
        setMeeting(found);
        setError(null);
        // Encerrada, a reunião não muda mais: para de perguntar.
        if (found.live) timer = setTimeout(() => void refresh(), POLL_INTERVAL_MS);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }

    void refresh();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [roomSid]);

  return (
    <SidebarLayout>
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 md:px-8 md:py-12">
        <Link
          to="/connections"
          className="text-sm text-gray-400 transition hover:text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
        >
          ← Conexões
        </Link>

        {error && (
          <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {!meeting && !error && <p className="text-gray-400">Carregando…</p>}

        {meeting && <Meeting meeting={meeting} />}
      </div>
    </SidebarLayout>
  );
}
