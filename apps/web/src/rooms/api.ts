export type RoomView = {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
};

export type ConexaoSala = {
  token: string;
  wsUrl: string;
};

async function erro(res: Response): Promise<never> {
  const corpo = (await res.json().catch(() => null)) as { message?: string } | null;
  throw new Error(corpo?.message ?? `Falha na requisição (${res.status})`);
}

export async function criarSala(name: string): Promise<RoomView> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ name }),
  });
  if (!res.ok) return erro(res);
  return (await res.json()) as RoomView;
}

export async function listarSalas(): Promise<RoomView[]> {
  const res = await fetch('/api/rooms', { credentials: 'include' });
  if (!res.ok) return erro(res);
  return (await res.json()) as RoomView[];
}

export async function pedirToken(slug: string): Promise<ConexaoSala> {
  const res = await fetch(`/api/rooms/${slug}/token`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return erro(res);
  return (await res.json()) as ConexaoSala;
}
