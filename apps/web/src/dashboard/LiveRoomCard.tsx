import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import type { LiveConnectionRoom } from '../connections/api';
import { STATUS_COLOR } from '../connections/format';
import type { LiveRoom } from './api';
import { countLabel, firstName, namesSummary, statusMix, type MixPart } from './format';

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export const BUTTON_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-[#3a3a3a] bg-[#202124] px-3.5 text-[13px] whitespace-nowrap text-[#e8eaed] transition hover:border-[#5f6368] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ab4f8] md:min-h-9';

function HealthBar({ mix }: { mix: MixPart[] }): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      {/* A barra só mostra proporção; o nome acessível diz os números. */}
      <div
        role="img"
        aria-label={`Saúde das conexões: ${mix.map((part) => part.label).join(', ')}`}
        className="flex h-1.5 gap-0.5 overflow-hidden rounded-[3px] bg-[#26272a]"
      >
        {mix.map((part) => (
          <span
            key={part.status}
            style={{ flex: `${part.count} 1 0`, backgroundColor: STATUS_COLOR[part.status] }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-[#bdc1c6]">
        {mix.map((part) => (
          <li key={part.status} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: STATUS_COLOR[part.status] }}
            />
            {part.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Uma sala ao vivo. `connection` é a mesma sala vista pela telemetria; sem
 * ela (a chamada falhou, ou a sala ainda não apareceu lá) o cartão sai sem a
 * barra de saúde em vez de inventar um status.
 */
export function LiveRoomCard({
  room,
  connection,
}: {
  room: LiveRoom;
  connection: LiveConnectionRoom | undefined;
}): JSX.Element {
  const name = room.title ?? room.name;
  const meta = [
    countLabel(room.participants, 'pessoa', 'pessoas'),
    `desde ${time(room.since)}`,
    room.observers > 0 ? `${countLabel(room.observers, 'admin', 'admins')} observando` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
  const mix = connection ? statusMix(connection.people.map((p) => p.status)) : [];
  const names = namesSummary(room.people.map((p) => firstName(p.name)));

  return (
    <article className="flex flex-col gap-3.5 rounded-[14px] border border-[#333] bg-[#1a1a1a] px-4 py-4 md:px-5 md:py-[18px]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="flex items-center gap-2 text-base font-medium break-words text-[#e8eaed]">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: STATUS_COLOR.boa }}
            />
            {name}
          </h3>
          <span className="text-[12.5px] text-[#9aa0a6]">{meta}</span>
        </div>
        <Link to="/connections" className={`${BUTTON_CLASS} shrink-0`}>
          Conexões<span className="sr-only"> de {name}</span>
        </Link>
      </div>

      {mix.length > 0 && <HealthBar mix={mix} />}

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#2a2a2a] pt-3">
        <span className="min-w-0 text-[13px] text-[#bdc1c6]">
          {names || 'Ninguém na sala agora'}
        </span>
        <Link
          to={`/watch/${room.name}`}
          target="_blank"
          rel="noopener noreferrer"
          className={BUTTON_CLASS}
        >
          Assistir silenciosamente
        </Link>
      </div>
    </article>
  );
}
