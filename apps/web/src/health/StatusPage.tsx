import type { JSX } from 'react';
import { useHealth, type Status } from './useHealth';

function Row({ name, status }: { name: string; status: Status }): JSX.Element {
  const isUp = status === 'up';
  return (
    <li className="flex items-center justify-between border-b border-slate-200 py-3">
      <span className="text-slate-700">{name}</span>
      <span
        data-testid={`status-${name.toLowerCase()}`}
        className={isUp ? 'font-medium text-emerald-600' : 'font-medium text-red-600'}
      >
        {isUp ? 'no ar' : 'fora do ar'}
      </span>
    </li>
  );
}

export function StatusPage(): JSX.Element {
  const { data, error, loading } = useHealth();

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Meet</h1>
      {loading && <p className="text-slate-500">Verificando serviços…</p>}
      {error && <p className="text-red-600">{error}</p>}
      {data && (
        <>
          <p className="mb-4 text-lg font-medium text-slate-900">
            {data.status === 'ok' ? 'Tudo no ar' : 'Serviço degradado'}
          </p>
          <ul>
            <Row name="Database" status={data.database} />
            <Row name="Livekit" status={data.livekit} />
          </ul>
        </>
      )}
    </main>
  );
}
