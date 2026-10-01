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
  name: string;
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
};

export type HistoryMeeting = {
  id: string;
  room: string;
  /** Id da reunião no SFU: liga o histórico ao detalhe de conexão de cada pessoa. */
  roomSid: string;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  peakParticipants: number;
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

export function fetchHistory(): Promise<HistoryMeeting[]> {
  return get<HistoryMeeting[]>('/api/admin/history');
}
