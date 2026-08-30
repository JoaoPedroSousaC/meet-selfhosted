import { useEffect, useState } from 'react';

export type Estado = 'up' | 'down';

export type HealthStatus = {
  status: 'ok' | 'degraded';
  database: Estado;
  livekit: Estado;
};

type Resultado = {
  data: HealthStatus | null;
  error: string | null;
  loading: boolean;
};

export function useHealth(): Resultado {
  const [data, setData] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ativo = true;
    fetch('/api/health')
      .then((res) => res.json() as Promise<HealthStatus>)
      .then((body) => {
        if (!ativo) return;
        setData(body);
        setError(null);
      })
      .catch((err: Error) => {
        if (!ativo) return;
        setError(`API inacessível: ${err.message}`);
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  return { data, error, loading };
}
