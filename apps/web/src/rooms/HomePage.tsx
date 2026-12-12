import { useState, type FormEvent, type JSX } from 'react';
import { isValidRoomSlug } from '@meet/shared';
import type { RoomView } from './api';

type Props = {
  rooms: RoomView[];
  onCreate: (name: string) => Promise<RoomView>;
  onNavigate: (path: string) => void;
  onRemove: (slug: string) => Promise<void>;
};

export function HomePage({ rooms, onCreate, onNavigate, onRemove }: Props): JSX.Element {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function create(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const room = await onCreate(name);
      onNavigate(`/room/${room.slug}`);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setCreating(false);
    }
  }

  function join(e: FormEvent): void {
    e.preventDefault();
    const trimmed = code.trim().toLowerCase();
    if (!isValidRoomSlug(trimmed)) {
      setError('Código inválido. O formato é abc-defg-hij.');
      return;
    }
    setError(null);
    onNavigate(`/room/${trimmed}`);
  }

  return (
    <div className="space-y-12 pb-12">
      <section>
        <h1 className="text-3xl font-medium text-[#e8eaed] mb-8">Início</h1>
        
        <div className="grid gap-6 md:grid-cols-2">
          {/* Card Criar Sala */}
          <div className="rounded-xl border border-[#333] bg-[#1a1a1a] p-6 transition-colors hover:border-[#555] flex flex-col">
            <h2 className="text-lg font-medium text-[#e8eaed] mb-2 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/10 text-blue-400">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </span>
              Nova Reunião
            </h2>
            <p className="text-sm text-gray-400 mb-6 flex-1">
              Crie uma sala exclusiva para você e sua equipe.
            </p>

            <form onSubmit={create} className="mt-auto">
              <div className="flex flex-col gap-3">
                <input
                  id="name"
                  aria-label="Nome da reunião"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Reunião de Pauta"
                  className="w-full rounded-lg border border-[#444] bg-[#222] px-4 py-2.5 text-sm text-[#e8eaed] placeholder:text-gray-500 focus-visible:border-blue-500 focus-visible:outline-none transition"
                />
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-50 focus-visible:outline-none"
                >
                  {creating ? 'Criando…' : 'Criar Reunião'}
                </button>
              </div>
            </form>
          </div>

          {/* Card Entrar na Sala */}
          <div className="rounded-xl border border-[#333] bg-[#1a1a1a] p-6 transition-colors hover:border-[#555] flex flex-col">
            <h2 className="text-lg font-medium text-[#e8eaed] mb-2 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500/10 text-purple-400">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </span>
              Entrar com Código
            </h2>
            <p className="text-sm text-gray-400 mb-6 flex-1">
              Possui um código de convite? Insira abaixo para entrar.
            </p>

            <form onSubmit={join} className="mt-auto">
              <div className="flex flex-col gap-3">
                <input
                  id="code"
                  aria-label="Código da reunião"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="abc-defg-hij"
                  className="w-full rounded-lg border border-[#444] bg-[#222] px-4 py-2.5 font-mono text-sm text-[#e8eaed] placeholder:text-gray-500 focus-visible:border-purple-500 focus-visible:outline-none transition"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#333] px-4 py-2.5 text-sm font-medium text-[#e8eaed] transition hover:bg-[#444] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-purple-500"
                >
                  Entrar na Sala
                </button>
              </div>
            </form>
          </div>
        </div>
        
        {error && <p className="mt-6 text-sm text-red-400 font-medium">{error}</p>}
      </section>

      <section>
        <h2 className="text-xl font-medium text-[#e8eaed] mb-6">Salas Recentes</h2>
        {rooms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#333] bg-[#1a1a1a]/50 p-10 text-center">
             <p className="text-sm text-gray-400">Nenhuma sala criada ainda.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <RoomCard
                key={room.id}
                room={room}
                onJoin={() => onNavigate(`/room/${room.slug}`)}
                onRemove={() => onRemove(room.slug)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function RoomCard({
  room,
  onJoin,
  onRemove,
}: {
  room: RoomView;
  onJoin: () => void;
  onRemove: () => Promise<void>;
}): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  async function remove(): Promise<void> {
    setRemoving(true);
    try {
      await onRemove();
    } finally {
      setRemoving(false);
      setConfirming(false);
    }
  }

  if (confirming) {
    return (
      <div className="rounded-xl border border-red-500/40 bg-[#1a1a1a] p-5 flex flex-col justify-between">
        <div>
          <p className="text-sm font-medium text-[#e8eaed]">Remover "{room.name}"?</p>
          <p className="mt-2 text-xs text-gray-400">
            O código para de funcionar e a reunião será encerrada.
          </p>
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => void remove()}
            disabled={removing}
            className="flex-1 rounded-lg bg-red-500/20 px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/30 disabled:opacity-50"
          >
            {removing ? '...' : 'Remover'}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="flex-1 rounded-lg border border-[#444] px-3 py-2 text-xs font-medium text-gray-300 transition hover:bg-[#333]"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group rounded-xl border border-[#333] bg-[#1a1a1a] p-5 transition-colors hover:border-[#555] flex flex-col justify-between h-36">
      <div className="flex justify-between items-start">
        <div className="min-w-0 pr-2">
          <h3 className="truncate font-medium text-[#e8eaed] text-base">{room.name}</h3>
          <p className="mt-1 font-mono text-xs text-gray-500">{room.slug}</p>
        </div>
        <button
          type="button"
          aria-label={`Remover ${room.name}`}
          onClick={() => setConfirming(true)}
          className="shrink-0 p-1.5 rounded-md text-gray-500 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/10 hover:text-red-400 focus-visible:opacity-100"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
      
      <button
        type="button"
        onClick={onJoin}
        className="w-full mt-4 rounded-lg bg-[#222] px-3 py-2 text-xs font-medium text-gray-300 transition hover:bg-[#333] border border-[#333] flex items-center justify-center gap-2"
      >
        Entrar
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-3 h-3" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
        </svg>
      </button>
    </div>
  );
}
