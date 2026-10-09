import { useEffect, useState, type JSX } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SidebarLayout } from '../App';
import { NameWithOrigin } from '../dashboard/DashboardPage';
import {
  fetchConnectionDetail,
  meetingPath,
  type ConnectionDetail,
  type SampleView,
} from './api';
import {
  PATH_LABEL,
  clientLabel,
  formatClock,
  formatKbps,
  formatMs,
  formatPercent,
  formatTimes,
  summarizeSamples,
} from './format';
import { LineChart, SERIES_COLORS } from './LineChart';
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

function size(width: number | null, height: number | null, fps: number | null): string {
  if (width === null || height === null) return '—';
  return fps === null ? `${width}×${height}` : `${width}×${height} · ${fps} fps`;
}

const READING_COLUMNS = [
  'Hora',
  'Qualidade',
  'Latência',
  'Jitter',
  'Perda ↑',
  'Perda ↓',
  'Envio',
  'Receb.',
  'Banda estimada',
  'Nível do mic',
  'Áudio picotando',
  'Câmera',
  'Apresentação',
  'Limitação',
  'Travamentos',
];

function Readings({ samples }: { samples: SampleView[] }): JSX.Element {
  return (
    <details className="rounded-xl border border-[#333] bg-[#1a1a1a] p-4">
      <summary className="cursor-pointer text-sm text-[#e8eaed]">Ver as leituras em tabela</summary>
      <div className="custom-scrollbar mt-3 overflow-x-auto">
        <table className="w-full min-w-[1100px] text-left text-xs">
          <thead>
            <tr className="text-gray-400">
              {READING_COLUMNS.map((column) => (
                <th key={column} scope="col" className="pb-2 pr-3 font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums text-[#e8eaed]">
            {samples.map((s) => (
              <tr key={s.at} className="border-t border-[#333]">
                <td className="py-1.5 pr-3">{formatClock(s.at)}</td>
                <td className="py-1.5 pr-3">{s.quality ?? '—'}</td>
                <td className="py-1.5 pr-3">{formatMs(s.rttMs)}</td>
                <td className="py-1.5 pr-3">{formatMs(s.jitterMs)}</td>
                <td className="py-1.5 pr-3">{formatPercent(s.upLossPct)}</td>
                <td className="py-1.5 pr-3">{formatPercent(s.downLossPct)}</td>
                <td className="py-1.5 pr-3">{formatKbps(s.sendKbps)}</td>
                <td className="py-1.5 pr-3">{formatKbps(s.recvKbps)}</td>
                <td className="py-1.5 pr-3">{formatKbps(s.availableOutKbps)}</td>
                <td className="py-1.5 pr-3">
                  {s.micLevel === null ? '—' : formatPercent(Math.round(s.micLevel * 100))}
                </td>
                <td className="py-1.5 pr-3">{formatPercent(s.audioConcealedPct)}</td>
                <td className="py-1.5 pr-3">{size(s.camWidth, s.camHeight, s.camFps)}</td>
                <td className="py-1.5 pr-3">{size(s.screenWidth, s.screenHeight, s.screenFps)}</td>
                <td className="py-1.5 pr-3">{s.limitation ?? '—'}</td>
                <td className="py-1.5 pr-3">
                  {s.freezeCount === null ? '—' : `${s.freezeCount} (${seconds(s.freezeMs ?? 0)})`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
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
          { label: 'Subida estimada', color: third, values: samples.map((s) => s.availableOutKbps) },
        ]}
      />
    </div>
  );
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

      <section className="space-y-4">
        <h2 className="text-sm font-medium tracking-wide text-gray-400 uppercase">Leituras</h2>
        {detail.samples.length > 0 ? (
          <>
            <Charts samples={detail.samples} />
            <Readings samples={detail.samples} />
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-6 text-center text-sm text-gray-400">
            {detail.samplesExpired
              ? 'As leituras numéricas desta reunião já passaram do prazo de retenção e foram apagadas. A linha do tempo abaixo é permanente.'
              : detail.live
                ? 'Ainda não há leituras desta pessoa. A primeira chega cerca de 10 segundos depois de ela entrar.'
                : detail.events.length === 0
                  ? 'Esta pessoa não enviou telemetria nesta reunião.'
                  : 'Não há leituras desta pessoa nesta reunião.'}
          </div>
        )}
      </section>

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

        {!detail && !error && <p className="text-gray-400">Carregando…</p>}

        {detail && <Detail detail={detail} />}
      </div>
    </SidebarLayout>
  );
}
