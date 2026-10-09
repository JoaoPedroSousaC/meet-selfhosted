import type { JSX, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TELEMETRY_THRESHOLDS, severityOf, type Severity } from '@meet/shared';
import { detailPath, meetingPath, type LiveConnection, type LiveConnectionRoom } from './api';
import {
  PATH_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
  clientLabel,
  formatAgo,
  formatHourMinute,
  formatTimes,
} from './format';
import {
  bySeverity,
  countStatuses,
  devicesLabel,
  hasProblem,
  networkLabel,
  statusCount,
} from './live';
import { Sparkline } from './Sparkline';

const FOCUS =
  'rounded focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none';

export const BUTTON = `inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-[#3a3a3a] bg-[#202124] px-3.5 text-[13px] text-[#e8eaed] hover:border-[#5f6368] ${FOCUS}`;

/** Só o ponto ganha cor; o texto ao lado continua neutro. */
export function Dot({ color }: { color: string }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

const { rttMs, jitterMs, lossPct } = TELEMETRY_THRESHOLDS;

const HINT = {
  status:
    'Boa; instável (qualidade ruim); caiu (reconectando ou sem reporte); em segundo plano (app ou aba fora da tela); sem telemetria (nunca reportou)',
  latency: `Tempo de ida e volta até o servidor. Atenção a partir de ${rttMs.warn} ms, ruim a partir de ${rttMs.bad} ms. O traço mostra os últimos 2 minutos`,
  jitter: `Variação no tempo de chegada dos pacotes. Atenção a partir de ${jitterMs.warn} ms, ruim a partir de ${jitterMs.bad} ms`,
  loss: `Pacotes perdidos nos últimos 10 s. Atenção a partir de ${lossPct.warn}%, ruim a partir de ${lossPct.bad}%`,
  lossUp: 'Do que a pessoa envia, quanto se perde no caminho até o servidor',
  lossDown: 'Do que o servidor manda para a pessoa, quanto se perde no caminho',
  bandwidth: 'Quanto a pessoa está enviando e recebendo agora',
  path: 'Por onde a mídia passa até o servidor. TCP e relay funcionam, mas indicam rede restrita: mais atraso e mais perda',
  network:
    'Tipo e velocidade da rede, quando o navegador informa. No computador, o Chrome só informa a velocidade (4g = rápida)',
  drops: 'Quantas vezes a conexão caiu nesta reunião',
} as const;

// --- células -----------------------------------------------------------------

type Alert = Exclude<Severity, 'ok'> | null;

const alertOf = (severity: Severity | null): Alert =>
  severity === 'warn' || severity === 'bad' ? severity : null;

/** Atenção é uma bolinha âmbar; ruim, uma marca quadrada vermelha — a forma também diferencia. */
function Mark({ alert }: { alert: Exclude<Alert, null> }): JSX.Element {
  return alert === 'warn' ? (
    <span
      role="img"
      aria-label="atenção"
      className="inline-block h-[7px] w-[7px] shrink-0 rounded-full bg-[#fab219]"
    />
  ) : (
    <span
      role="img"
      aria-label="ruim"
      className="inline-block h-[7px] w-[7px] shrink-0 rounded-[1px] bg-[#e5534b]"
    />
  );
}

const MUTED = 'text-[#898781]';
const GROUP_START = 'border-l border-[#34363a]';

function cellClass(align: 'left' | 'right', alert: Alert, groupStart: boolean): string {
  return [
    'h-14 border-t border-[#262626] px-3 py-2 whitespace-nowrap text-[#e8eaed] group-first:border-t-0',
    align === 'right' ? 'text-right tabular-nums' : 'text-left',
    // A célula ruim ganha fundo avermelhado; o texto não muda de cor.
    alert === 'bad'
      ? 'bg-[#2e1d1d] group-hover:bg-[#3a2323]'
      : 'bg-[#1a1a1a] group-hover:bg-[#222326]',
    groupStart ? GROUP_START : '',
  ].join(' ');
}

function decimal(value: number, digits: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
}

/** Número sem unidade (ela está no cabeçalho); zero e travessão ficam apagados. */
function NumberCell({
  value,
  digits = 0,
  alert = null,
  groupStart = false,
  before,
}: {
  value: number | null;
  digits?: number;
  alert?: Alert;
  groupStart?: boolean;
  before?: ReactNode;
}): JSX.Element {
  return (
    <td className={cellClass('right', alert, groupStart)}>
      <span className="inline-flex items-center justify-end gap-[7px]">
        {before}
        {alert && <Mark alert={alert} />}
        <span className={value === null || value === 0 ? MUTED : undefined}>
          {value === null ? '—' : decimal(value, digits)}
        </span>
      </span>
    </td>
  );
}

function TextCell({
  text,
  alert = null,
  groupStart = false,
}: {
  text: string | null;
  alert?: Alert;
  groupStart?: boolean;
}): JSX.Element {
  return (
    <td className={cellClass('left', alert, groupStart)}>
      <span className="inline-flex items-center gap-[7px]">
        {alert && <Mark alert={alert} />}
        <span className={text === null ? MUTED : undefined}>{text ?? '—'}</span>
      </span>
    </td>
  );
}

function StatusCell({ person, now }: { person: LiveConnection; now: number }): JSX.Element {
  const silent = person.status === 'caiu' || person.status === 'segundo-plano';
  const ago = silent ? formatAgo(person.lastReportAt, now) : null;
  return (
    <td className={cellClass('left', null, true)}>
      <span className="flex flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <Dot color={STATUS_COLOR[person.status]} />
          {STATUS_LABEL[person.status]}
        </span>
        {ago && (
          <span className="text-xs text-[#9aa0a6]">
            {person.status === 'segundo-plano' ? `fora da tela há ${ago}` : `sem reporte há ${ago}`}
          </span>
        )}
      </span>
    </td>
  );
}

// --- linha -------------------------------------------------------------------

/** Fixa à esquerda: rolando para o lado, ainda se sabe de quem é cada número. */
const PERSON_COLUMN = 'sticky left-0 z-10 border-r border-[#3a3a3a] pr-3 pl-4 text-left md:pl-5';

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
  const loss = (value: number | null): Alert => alertOf(severityOf('lossPct', value));
  // TCP e relay funcionam, mas são o sinal de rede restrita (firewall, VPN).
  const restricted = person.path === 'tcp' || person.path === 'relay';

  return (
    <tr className="group">
      <th
        scope="row"
        title={devicesLabel(person.devices) ?? undefined}
        className={`${PERSON_COLUMN} border-t border-[#262626] py-2 font-normal whitespace-normal group-first:border-t-0 bg-[#1a1a1a] group-hover:bg-[#222326]`}
      >
        {/* A largura mínima vai no conteúdo: em célula de tabela, min-width não vale. */}
        <span className="flex min-w-32 flex-col items-start gap-0.5 md:min-w-40">
          <Link
            to={detailPath(roomSid, person.identity)}
            className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm hover:underline ${FOCUS}`}
          >
            {/* A etiqueta desce para a linha de baixo quando a coluna aperta, em
                vez de espremer o nome: ela diz que o nome não foi verificado. */}
            <span className="text-[#e8eaed]">{person.name}</span>
            {person.isGuest && (
              <span
                title="convidado — nome não verificado"
                className="rounded bg-[#5f4b1f] px-1.5 text-[10px] font-medium text-[#fdd663]"
              >
                convidado
              </span>
            )}
          </Link>
          {client && <span className="text-xs text-[#9aa0a6]">{client}</span>}
          {person.networkChanges > 0 && (
            <span className="text-xs text-[#9aa0a6]">{`trocou de rede ${formatTimes(person.networkChanges)}`}</span>
          )}
        </span>
      </th>
      <StatusCell person={person} now={now} />
      <NumberCell
        value={sample?.rttMs ?? null}
        alert={alertOf(severityOf('rttMs', sample?.rttMs ?? null))}
        groupStart
        before={<Sparkline values={person.recentRtt} />}
      />
      <NumberCell
        value={sample?.jitterMs ?? null}
        alert={alertOf(severityOf('jitterMs', sample?.jitterMs ?? null))}
      />
      <NumberCell
        value={sample?.upLossPct ?? null}
        digits={1}
        alert={loss(sample?.upLossPct ?? null)}
        groupStart
      />
      <NumberCell
        value={sample?.downLossPct ?? null}
        digits={1}
        alert={loss(sample?.downLossPct ?? null)}
      />
      <NumberCell value={sample?.sendKbps ?? null} groupStart />
      <NumberCell value={sample?.recvKbps ?? null} />
      <TextCell
        text={person.path ? (PATH_LABEL[person.path] ?? person.path) : null}
        alert={restricted ? 'warn' : null}
        groupStart
      />
      <TextCell text={networkLabel(person.network)} />
      <NumberCell value={person.drops} alert={person.drops > 0 ? 'bad' : null} groupStart />
    </tr>
  );
}

// --- cabeçalho -----------------------------------------------------------------

const HEAD = 'bg-[#202124] px-3 font-medium whitespace-nowrap text-[#e8eaed]';
const GROUP_HEAD = `${HEAD} h-7 border-b border-[#34363a] text-left text-[11px] font-semibold tracking-[0.07em] text-[#bdc1c6] uppercase`;
const TALL_HEAD = `${HEAD} border-b border-[#46484c] pb-2.5 align-bottom text-[12.5px]`;
const COLUMN_HEAD = `${HEAD} h-10 border-b border-[#46484c] align-middle text-[12.5px]`;

function Column({
  label,
  unit,
  hint,
  align = 'right',
  groupStart = false,
}: {
  label: string;
  unit?: string;
  hint?: string;
  align?: 'left' | 'right';
  groupStart?: boolean;
}): JSX.Element {
  return (
    <th
      scope="col"
      title={hint}
      className={`${COLUMN_HEAD} ${align === 'right' ? 'text-right' : 'text-left'} ${groupStart ? GROUP_START : ''} ${hint ? 'cursor-help' : ''}`}
    >
      <span className="block leading-tight">{label}</span>
      {/* Sem unidade, uma linha vazia mantém os rótulos na mesma altura. */}
      {unit ? (
        <span className="block text-[11px] leading-tight font-normal text-[#898781]">{unit}</span>
      ) : (
        <span aria-hidden="true" className="block text-[11px] leading-tight">
          {'\u00a0'}
        </span>
      )}
    </th>
  );
}

function Group({ label, hint }: { label: string; hint?: string }): JSX.Element {
  return (
    <th
      scope="colgroup"
      colSpan={2}
      title={hint}
      className={`${GROUP_HEAD} ${GROUP_START} ${hint ? 'cursor-help' : ''}`}
    >
      {label}
    </th>
  );
}

function LiveTable({
  roomSid,
  people,
  now,
}: {
  roomSid: string;
  people: LiveConnection[];
  now: number;
}): JSX.Element {
  return (
    // A tabela é larga por natureza; em tela estreita ela rola dentro do
    // cartão, com a coluna da pessoa parada, em vez de espremer as colunas.
    <div className="custom-scrollbar overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-[13px]">
        {/* Larguras fixas para os números: as salas ficam alinhadas umas com
            as outras, e a sobra vai toda para a coluna da pessoa. */}
        <colgroup>
          <col />
        </colgroup>
        <colgroup>
          <col className="w-[148px]" />
        </colgroup>
        <colgroup>
          <col className="w-[132px]" />
          <col className="w-[64px]" />
        </colgroup>
        <colgroup>
          <col className="w-[64px]" />
          <col className="w-[64px]" />
        </colgroup>
        <colgroup>
          <col className="w-[72px]" />
          <col className="w-[72px]" />
        </colgroup>
        <colgroup>
          <col className="w-[124px]" />
          <col className="w-[108px]" />
        </colgroup>
        <colgroup>
          <col className="w-[68px]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" rowSpan={2} className={`${TALL_HEAD} ${PERSON_COLUMN} z-20`}>
              Pessoa
            </th>
            <th
              scope="col"
              rowSpan={2}
              title={HINT.status}
              className={`${TALL_HEAD} ${GROUP_START} cursor-help text-left`}
            >
              Status
            </th>
            <Group label="Conexão" />
            <Group label="Perda de pacotes" hint={HINT.loss} />
            <Group label="Banda" hint={HINT.bandwidth} />
            <Group label="Rede" />
            <th
              scope="col"
              rowSpan={2}
              title={HINT.drops}
              className={`${TALL_HEAD} ${GROUP_START} cursor-help text-right`}
            >
              Quedas
            </th>
          </tr>
          <tr>
            <Column label="Latência" unit="ms · 2 min" hint={HINT.latency} groupStart />
            <Column label="Jitter" unit="ms" hint={HINT.jitter} />
            <Column label="Envio" unit="%" hint={HINT.lossUp} groupStart />
            <Column label="Receb." unit="%" hint={HINT.lossDown} />
            <Column label="Envio" unit="kbps" groupStart />
            <Column label="Receb." unit="kbps" />
            <Column label="Caminho" hint={HINT.path} align="left" groupStart />
            <Column label="Tipo" hint={HINT.network} align="left" />
          </tr>
        </thead>
        <tbody>
          {people.map((person) => (
            <PersonRow key={person.identity} roomSid={roomSid} person={person} now={now} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- cartão ------------------------------------------------------------------

export function LiveRoomCard({
  room,
  now,
  onlyProblems,
}: {
  room: LiveConnectionRoom;
  now: number;
  onlyProblems: boolean;
}): JSX.Element {
  const sorted = bySeverity(room.people);
  const shown = onlyProblems ? sorted.filter(hasProblem) : sorted;
  const count = room.people.length;

  return (
    <article className="overflow-hidden rounded-xl border border-[#333] bg-[#1a1a1a]">
      <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-b border-[#2a2a2a] px-5 py-4">
        <div className="flex min-w-0 flex-col gap-1">
          {/* O nome que deram à sala quando há; senão o código, que é o nome
              dela no LiveKit — em fonte mono, como no convite. */}
          <h2
            className={`text-[17px] font-medium break-all text-[#e8eaed] ${room.title ? '' : 'font-mono'}`}
          >
            <Link to={meetingPath(room.sid)} className={`hover:underline ${FOCUS}`}>
              {room.title ?? room.name}
            </Link>
          </h2>
          <span className="text-xs text-[#9aa0a6]">
            {room.title && <span className="font-mono">{`${room.name} · `}</span>}
            {`${count} ${count === 1 ? 'pessoa' : 'pessoas'} · desde ${formatHourMinute(room.since)}`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5">
          <ul
            aria-label="Status nesta reunião"
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-[#bdc1c6]"
          >
            {countStatuses(room.people).map(({ status, count: n }) => (
              <li key={status} className="inline-flex items-center gap-1.5">
                <Dot color={STATUS_COLOR[status]} />
                {statusCount(status, n)}
              </li>
            ))}
          </ul>
          <Link to={meetingPath(room.sid)} className={BUTTON}>
            Ver a reunião inteira
          </Link>
        </div>
      </header>
      {shown.length === 0 ? (
        <p className="px-5 py-[18px] text-[13.5px] text-[#9aa0a6]">
          Ninguém com problema nesta reunião.
        </p>
      ) : (
        <LiveTable roomSid={room.sid} people={shown} now={now} />
      )}
    </article>
  );
}
