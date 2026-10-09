export type LivePerson = {
  identity: string;
  name: string;
  /** Nome auto-declarado: entrou por link, sem autenticar. */
  isGuest: boolean;
  camera: boolean;
  microphone: boolean;
  screen: boolean;
};

export type LiveRoom = {
  /** O código da sala (o nome dela no SFU). */
  name: string;
  /** O nome que deram à sala ao criá-la. Null sem cadastro. */
  title: string | null;
  sid: string;
  participants: number;
  /** Admins observando em silêncio — contados, mas fora da lista de pessoas. */
  observers: number;
  since: string;
  people: LivePerson[];
};

export type HistoryParticipation = {
  identity: string;
  name: string;
  isGuest: boolean;
  joinedAt: string;
  leftAt: string | null;
  durationMinutes: number | null;
  closedBy: string | null;
  /** As quedas da pessoa nesta reunião. */
  drops: number;
  /** Do client_info dela nesta reunião; null quando a telemetria não disse. */
  mobile: boolean | null;
};

export type HistoryMeeting = {
  id: string;
  /** O código da sala (o nome dela no SFU). */
  room: string;
  /** O nome que deram à sala ao criá-la. Null sem cadastro. */
  title: string | null;
  /** Id da reunião no SFU: liga o histórico ao detalhe de conexão de cada pessoa. */
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  peakParticipants: number;
  drops: number;
  /** Quedas de muita gente junto: apontam para o servidor, não para cada um. */
  collectiveDrops: number;
  participations: HistoryParticipation[];
};

export async function get<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'include' });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? `Falha na requisição (${res.status})`);
  }
  return (await res.json()) as T;
}

export function fetchActiveRooms(): Promise<LiveRoom[]> {
  return get<LiveRoom[]>('/api/admin/active-rooms');
}

/** Sem `before`, as reuniões mais recentes; com ele, as que começaram antes desse instante. */
export function fetchHistory(before?: string): Promise<HistoryMeeting[]> {
  const query = before ? `?before=${encodeURIComponent(before)}` : '';
  return get<HistoryMeeting[]>(`/api/admin/history${query}`);
}
