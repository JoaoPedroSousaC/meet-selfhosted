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

/** Entrada sem conta: o nome é auto-declarado e o backend marca a identity. */
export async function pedirTokenDeConvidado(slug: string, name: string): Promise<ConexaoSala> {
  const res = await fetch(`/api/rooms/${slug}/guest-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) return erro(res);
  return (await res.json()) as ConexaoSala;
}

/** Observação silenciosa — só ADMIN. Entra invisível, recebendo áudio e vídeo. */
export async function pedirTokenDeObservacao(slug: string): Promise<ConexaoSala> {
  const res = await fetch(`/api/rooms/${slug}/watch-token`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return erro(res);
  return (await res.json()) as ConexaoSala;
}

/** Remove uma sala. Só o criador ou um admin consegue; derruba a reunião. */
export async function removerSala(slug: string): Promise<void> {
  const res = await fetch(`/api/rooms/${slug}`, { method: 'DELETE', credentials: 'include' });
  if (!res.ok && res.status !== 204) return erro(res);
}
