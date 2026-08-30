import { useState, type FormEvent, type JSX } from 'react';

type Props = {
  nomeDaSala: string;
  onEntrar: (nome: string) => Promise<void>;
};

export function EntradaDeConvidado({ nomeDaSala, onEntrar }: Props): JSX.Element {
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function submeter(e: FormEvent): Promise<void> {
    e.preventDefault();
    const limpo = nome.trim();
    if (!limpo) return;

    setErro(null);
    setEntrando(true);
    try {
      await onEntrar(limpo);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setEntrando(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="mb-1 text-xl font-semibold text-slate-900">Entrar na reunião</h1>
      <p className="mb-6 text-sm text-slate-500">{nomeDaSala}</p>

      <form onSubmit={submeter} className="space-y-4">
        <div>
          <label htmlFor="nome-convidado" className="mb-1 block text-sm text-slate-700">
            Seu nome
          </label>
          <input
            id="nome-convidado"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={60}
            className="w-full rounded border border-slate-300 px-3 py-2"
          />
        </div>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <button
          type="submit"
          disabled={entrando}
          className="w-full rounded bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {entrando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        <a href="/" className="underline">
          Entrar com minha conta
        </a>
      </p>
    </main>
  );
}
