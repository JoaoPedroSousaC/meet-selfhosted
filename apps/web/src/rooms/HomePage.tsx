import { useState, type FormEvent, type JSX } from 'react';
import { isValidRoomSlug } from '@meet/shared';
import type { RoomView } from './api';

type Props = {
  salas: RoomView[];
  onCriar: (name: string) => Promise<RoomView>;
  onNavegar: (caminho: string) => void;
  onRemover: (slug: string) => Promise<void>;
};

export function HomePage({ salas, onCriar, onNavegar, onRemover }: Props): JSX.Element {
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  async function criar(e: FormEvent): Promise<void> {
    e.preventDefault();
    setErro(null);
    setCriando(true);
    try {
      const sala = await onCriar(nome);
      onNavegar(`/sala/${sala.slug}`);
    } catch (erroCriacao) {
      setErro((erroCriacao as Error).message);
    } finally {
      setCriando(false);
    }
  }

  function entrar(e: FormEvent): void {
    e.preventDefault();
    const limpo = codigo.trim().toLowerCase();
    if (!isValidRoomSlug(limpo)) {
      setErro('Código inválido. O formato é abc-defg-hij.');
      return;
    }
    setErro(null);
    onNavegar(`/sala/${limpo}`);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
      <section>
        <h2 className="text-3xl font-normal text-[#e8eaed]">Reuniões com vídeo, do seu jeito</h2>
        <p className="mt-2 text-[#9aa0a6]">Crie uma sala e compartilhe o código, ou entre em uma.</p>

        <form onSubmit={criar} className="mt-8">
          <label htmlFor="nome" className="mb-2 block text-sm text-[#9aa0a6]">
            Nome da reunião
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="nome"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Diária do time"
              className="flex-1 rounded-lg border border-[#5f6368] bg-[#3c4043] px-4 py-3 text-[#e8eaed] placeholder:text-[#9aa0a6] focus-visible:border-[#8ab4f8] focus-visible:ring-1 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
            />
            <button
              type="submit"
              disabled={criando}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#8ab4f8] px-6 py-3 font-medium text-[#202124] transition hover:bg-[#aecbfa] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              {criando ? 'Criando…' : 'Criar reunião'}
            </button>
          </div>
        </form>

        <form onSubmit={entrar} className="mt-6 border-t border-[#3c4043] pt-6">
          <label htmlFor="codigo" className="mb-2 block text-sm text-[#9aa0a6]">
            Código da reunião
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="codigo"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="abc-defg-hij"
              className="flex-1 rounded-lg border border-[#5f6368] bg-transparent px-4 py-3 font-mono text-[#e8eaed] placeholder:text-[#5f6368] focus-visible:border-[#8ab4f8] focus-visible:ring-1 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg border border-[#5f6368] px-6 py-3 font-medium text-[#e8eaed] transition hover:bg-[#3c4043] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
            >
              Entrar
            </button>
          </div>
        </form>

        {erro && <p className="mt-4 text-sm text-[#f28b82]">{erro}</p>}
      </section>

      <aside>
        <h3 className="mb-3 text-sm font-medium tracking-wide text-[#9aa0a6] uppercase">
          Suas salas
        </h3>
        {salas.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#3c4043] p-6 text-sm text-[#9aa0a6]">
            As salas que você criar aparecem aqui, prontas para reabrir.
          </p>
        ) : (
          <ul className="space-y-2">
            {salas.map((sala) => (
              <CardDeSala
                key={sala.id}
                sala={sala}
                onEntrar={() => onNavegar(`/sala/${sala.slug}`)}
                onRemover={() => onRemover(sala.slug)}
              />
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function CardDeSala({
  sala,
  onEntrar,
  onRemover,
}: {
  sala: RoomView;
  onEntrar: () => void;
  onRemover: () => Promise<void>;
}): JSX.Element {
  const [confirmando, setConfirmando] = useState(false);
  const [removendo, setRemovendo] = useState(false);

  async function remover(): Promise<void> {
    setRemovendo(true);
    try {
      await onRemover();
    } finally {
      setRemovendo(false);
      setConfirmando(false);
    }
  }

  if (confirmando) {
    return (
      <li className="rounded-lg border border-[#ea4335]/40 bg-[#3c4043] p-4">
        <p className="text-sm text-[#e8eaed]">Remover “{sala.name}”?</p>
        <p className="mt-1 text-xs text-[#9aa0a6]">
          O código para de funcionar e qualquer reunião em andamento é encerrada.
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => void remover()}
            disabled={removendo}
            className="rounded-full bg-[#ea4335] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-[#f28b82] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            {removendo ? 'Removendo…' : 'Confirmar remoção'}
          </button>
          <button
            type="button"
            onClick={() => setConfirmando(false)}
            className="rounded-full px-4 py-1.5 text-sm text-[#9aa0a6] transition hover:bg-white/5 hover:text-[#e8eaed] focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
          >
            Cancelar
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="group flex items-center gap-3 rounded-lg border border-[#3c4043] p-4 transition hover:border-[#5f6368]">
      <button type="button" onClick={onEntrar} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[#e8eaed]">{sala.name}</span>
        <span className="block font-mono text-xs text-[#9aa0a6]">{sala.slug}</span>
      </button>
      <button
        type="button"
        aria-label={`Remover ${sala.name}`}
        onClick={() => setConfirmando(true)}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] opacity-0 transition group-hover:opacity-100 hover:bg-[#ea4335]/20 hover:text-[#f28b82] focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path
            d="M6 19a2 2 0 002 2h8a2 2 0 002-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"
            fill="currentColor"
          />
        </svg>
      </button>
    </li>
  );
}
