import { useEffect, useState } from 'react';

export type Status = 'up' | 'down';

export type HealthStatus = {
  status: 'ok' | 'degraded';
  database: Status;
  livekit: Status;
};

type Result = {
  data: HealthStatus | null;
  error: string | null;
  loading: boolean;
};

export function useHealth(): Result {
  const [data, setData] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => res.json() as Promise<HealthStatus>)
      .then((body) => {
        if (!active) return;
        setData(body);
        setError(null);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(`API inacessível: ${err.message}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { data, error, loading };
}
