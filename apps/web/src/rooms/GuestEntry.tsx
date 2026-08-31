import { useState, type FormEvent, type JSX } from 'react';

type Props = {
  roomName: string;
  onJoin: (name: string) => Promise<void>;
};

export function GuestEntry({ roomName, onJoin }: Props): JSX.Element {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    setError(null);
    setJoining(true);
    try {
      await onJoin(trimmed);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="mb-1 text-xl font-semibold text-slate-900">Entrar na reunião</h1>
      <p className="mb-6 text-sm text-slate-500">{roomName}</p>

      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="guest-name" className="mb-1 block text-sm text-slate-700">
            Seu nome
          </label>
          <input
            id="guest-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            className="w-full rounded border border-slate-300 px-3 py-2"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={joining}
          className="w-full rounded bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {joining ? 'Entrando…' : 'Entrar'}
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
