import { useEffect, useState, type JSX } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SidebarLayout } from '../App';
import { NameWithOrigin } from '../dashboard/DashboardPage';
import { fetchConnectionDetail, meetingPath, type ConnectionDetail } from './api';
import {
  PATH_LABEL,
  clientLabel,
  formatClock,
  formatMs,
  formatPercent,
  formatTimes,
  summarizeSamples,
} from './format';
import { ReadingsSection } from './ReadingsSection';
import { describeEvent } from './timeline';

const POLL_INTERVAL_MS = 5000;

function Fact({ label, value }: { label: string; value: string | null }): JSX.Element {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[#898781]">{label}</dt>
      <dd className="text-sm break-words text-[#e8eaed]">{value ?? '—'}</dd>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-xl border border-[#333] bg-[#1a1a1a] p-4">
      <div className="text-xs text-gray-400">{label}</div>
      <div className="mt-1 text-xl font-semibold text-[#e8eaed]">{value}</div>
    </div>
  );
}

function seconds(ms: number): string {
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
}

/** Por que não há leitura nenhuma — cada caso pede uma explicação diferente. */
function emptyReadingsMessage(detail: ConnectionDetail): string {
  if (detail.samplesExpired) {
    return 'As leituras numéricas desta reunião já passaram do prazo de retenção e foram apagadas. A linha do tempo abaixo é permanente.';
  }
  if (detail.live) {
    return 'Ainda não há leituras desta pessoa. A primeira chega cerca de 10 segundos depois de ela entrar.';
  }
  return detail.events.length === 0
    ? 'Esta pessoa não enviou telemetria nesta reunião.'
    : 'Não há leituras desta pessoa nesta reunião.';
}

function Detail({ detail }: { detail: ConnectionDetail }): JSX.Element {
  const summary = summarizeSamples(detail.samples);
  const presence = detail.joinedAt
    ? `${formatClock(detail.joinedAt)} – ${detail.leftAt ? formatClock(detail.leftAt) : 'na reunião agora'}`
    : null;

  return (
    <>
      <header className="space-y-4">
        <h1 className="text-3xl font-medium text-[#e8eaed]">
          <NameWithOrigin person={detail} />
        </h1>
        <Link
          to={meetingPath(detail.roomSid)}
          className="inline-block text-sm text-[#8ab4f8] rounded hover:underline focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
        >
          Ver a reunião inteira
        </Link>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
          <Fact label="Reunião" value={detail.roomName} />
          <Fact label="Presença" value={presence} />
          <Fact label="Navegador e sistema" value={clientLabel(detail.client)} />
          <Fact
            label="Caminho da mídia"
            value={detail.path ? (PATH_LABEL[detail.path] ?? detail.path) : null}
          />
          <Fact
            label="Rede pública"
            value={
              detail.publicNetwork && detail.networkChanges > 0
                ? `${detail.publicNetwork} · trocou ${formatTimes(detail.networkChanges)}`
                : detail.publicNetwork
            }
          />
          <Fact label="Microfone" value={detail.devices.microphone} />
          <Fact label="Câmera" value={detail.devices.camera} />
          <Fact label="Saída de som" value={detail.devices.speaker} />
        </dl>
      </header>

      <section aria-label="Resumo" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Quedas" value={String(detail.drops)} />
        <Tile label="Pior latência" value={formatMs(summary.worstRttMs)} />
        <Tile
          label="Travamentos de vídeo"
          value={`${summary.freezeCount} (${seconds(summary.freezeMs)})`}
        />
        <Tile label="Limitada por CPU" value={formatPercent(summary.cpuLimitedPct)} />
        <Tile label="Limitada por banda" value={formatPercent(summary.bandwidthLimitedPct)} />
      </section>

      <ReadingsSection
        samples={detail.samples}
        events={detail.events}
        emptyMessage={emptyReadingsMessage(detail)}
      />

      <section className="space-y-4">
        <h2 className="text-sm font-medium tracking-wide text-gray-400 uppercase">
          Linha do tempo
        </h2>
        {detail.events.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum evento registrado.</p>
        ) : (
          <ol className="divide-y divide-[#333] rounded-xl border border-[#333] bg-[#1a1a1a] px-5">
            {detail.events.map((event) => (
              <li key={event.id} className="flex gap-4 py-2.5 text-sm">
                <time dateTime={event.at} className="shrink-0 text-gray-400 tabular-nums">
                  {formatClock(event.at)}
                </time>
                <span className="break-words text-[#e8eaed]">{describeEvent(event)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

export function ParticipantDetailPage(): JSX.Element {
  const { roomSid = '', identity = '' } = useParams();
  const [detail, setDetail] = useState<ConnectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh(): Promise<void> {
      try {
        const found = await fetchConnectionDetail(roomSid, identity);
        if (!active) return;
        // O que estava na tela continua lá enquanto a atualização chega: sem
        // esqueleto e sem salto de layout a cada 5 s.
        setDetail(found);
        setError(null);
        // Só continua atualizando enquanto a pessoa está na reunião; depois, o
        // registro não muda mais.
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
  }, [roomSid, identity]);

  return (
    <SidebarLayout>
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 md:px-8 md:py-12">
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

        {!detail && !error && <p className="text-gray-400">Carregando…</p>}

        {detail && <Detail detail={detail} />}
      </div>
    </SidebarLayout>
  );
}
