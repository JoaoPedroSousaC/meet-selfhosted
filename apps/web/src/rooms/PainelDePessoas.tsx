import type { JSX } from 'react';
import { useParticipants } from '@livekit/components-react';
import { IndicadorDeConexao } from './IndicadorDeConexao';
import { IndicadorDeFala } from './IndicadorDeFala';
import { chaveDaCamera } from './fixacao';

type Props = {
  aberto: boolean;
  onFechar: () => void;
  fixado: string | null;
  onFixar: (identity: string | null) => void;
};

export function PainelDePessoas({ aberto, onFechar, fixado, onFixar }: Props): JSX.Element | null {
  const pessoas = useParticipants();

  if (!aberto) return null;

  return (
    <aside className="flex h-full min-h-0 w-full shrink-0 flex-col rounded-lg bg-white lg:w-80">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-base text-slate-800">Pessoas</h2>
        <button
          type="button"
          aria-label="Fechar pessoas"
          onClick={onFechar}
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:outline-none"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              d="M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"
              fill="currentColor"
            />
          </svg>
        </button>
      </header>

      <p className="px-4 pt-3 pb-1 text-xs text-slate-500">
        {`${pessoas.length} ${pessoas.length === 1 ? 'pessoa' : 'pessoas'}`}
      </p>

      <ul className="flex-1 overflow-y-auto px-2 pb-3">
        {pessoas.map((p) => {
          const nome = p.name || p.identity;
          const estaFixada = fixado === chaveDaCamera(p.identity);

          return (
            <li
              key={p.identity}
              className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs text-slate-700">
                {nome.charAt(0).toUpperCase()}
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-slate-800">{nome}</span>
                {p.isLocal && <span className="text-xs text-slate-500">você</span>}
              </span>

              {p.isMicrophoneEnabled && <IndicadorDeFala participant={p} nome={nome} />}

              <IndicadorDeConexao participant={p} nome={nome} sempre />

              {!p.isMicrophoneEnabled && (
                <span
                  role="img"
                  aria-label={`${nome} está com o microfone mudo`}
                  className="text-slate-400"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                    <path
                      d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
                      fill="currentColor"
                    />
                  </svg>
                </span>
              )}

              <button
                type="button"
                aria-label={estaFixada ? `Desafixar ${nome}` : `Fixar ${nome}`}
                onClick={() => onFixar(estaFixada ? null : chaveDaCamera(p.identity))}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:ring-2 focus-visible:ring-[#1a73e8] focus-visible:outline-none ${
                  estaFixada
                    ? 'bg-[#1a73e8] text-white'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                <IconeAlfinete />
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function IconeAlfinete(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        d="M16 9V4h1a1 1 0 000-2H7a1 1 0 000 2h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"
        fill="currentColor"
      />
    </svg>
  );
}
