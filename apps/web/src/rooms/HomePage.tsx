import { useState, type FormEvent, type JSX } from 'react';
import { isValidRoomSlug } from '@meet/shared';
import type { RoomView } from './api';

type Props = {
  salas: RoomView[];
  onCriar: (name: string) => Promise<RoomView>;
  onNavegar: (caminho: string) => void;
};

export function HomePage({ salas, onCriar, onNavegar }: Props): JSX.Element {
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
    <div className="space-y-8">
      <form onSubmit={criar} className="space-y-2">
        <label htmlFor="nome" className="block text-sm text-slate-700">
          Nome da sala
        </label>
        <div className="flex gap-2">
          <input
            id="nome"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="flex-1 rounded border border-slate-300 px-3 py-2"
          />
          <button
            type="submit"
            disabled={criando}
            className="rounded bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-50"
          >
            Criar sala
          </button>
        </div>
      </form>

      <form onSubmit={entrar} className="space-y-2">
        <label htmlFor="codigo" className="block text-sm text-slate-700">
          Código da sala
        </label>
        <div className="flex gap-2">
          <input
            id="codigo"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="abc-defg-hij"
            className="flex-1 rounded border border-slate-300 px-3 py-2"
          />
          <button type="submit" className="rounded border border-slate-300 px-4 py-2">
            Entrar
          </button>
        </div>
      </form>

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      {salas.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-medium text-slate-500">Suas salas</h2>
          <ul className="divide-y divide-slate-200">
            {salas.map((sala) => (
              <li key={sala.id} className="flex items-center justify-between py-2">
                <span className="text-slate-800">{sala.name}</span>
                <button
                  onClick={() => onNavegar(`/sala/${sala.slug}`)}
                  className="text-sm text-slate-500 underline"
                >
                  {sala.slug}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
