export type RoomView = {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
};

export type RoomConnection = {
  token: string;
  wsUrl: string;
  /** Autoriza reportar telemetria de conexão. O token de observação não traz. */
  telemetryToken?: string;
};

async function fail(res: Response): Promise<never> {
  const body = (await res.json().catch(() => null)) as { message?: string } | null;
  throw new Error(body?.message ?? `Falha na requisição (${res.status})`);
}

export async function createRoom(name: string): Promise<RoomView> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ name }),
  });
  if (!res.ok) return fail(res);
  return (await res.json()) as RoomView;
}

export async function listRooms(): Promise<RoomView[]> {
  const res = await fetch('/api/rooms', { credentials: 'include' });
  if (!res.ok) return fail(res);
  return (await res.json()) as RoomView[];
}

export async function requestToken(slug: string): Promise<RoomConnection> {
  const res = await fetch(`/api/rooms/${slug}/token`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return fail(res);
  return (await res.json()) as RoomConnection;
}

/** Entrada sem conta: o nome é auto-declarado e o backend marca a identity. */
export async function requestGuestToken(slug: string, name: string): Promise<RoomConnection> {
  const res = await fetch(`/api/rooms/${slug}/guest-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) return fail(res);
  return (await res.json()) as RoomConnection;
}

/** Observação silenciosa — só ADMIN. Entra invisível, recebendo áudio e vídeo. */
export async function requestWatchToken(slug: string): Promise<RoomConnection> {
  const res = await fetch(`/api/rooms/${slug}/watch-token`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return fail(res);
  return (await res.json()) as RoomConnection;
}

/** Remove uma sala. Só o criador ou um admin consegue; derruba a reunião. */
export async function removeRoom(slug: string): Promise<void> {
  const res = await fetch(`/api/rooms/${slug}`, { method: 'DELETE', credentials: 'include' });
  if (!res.ok && res.status !== 204) return fail(res);
}
