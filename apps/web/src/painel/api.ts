export type PessoaAoVivo = {
  identity: string;
  nome: string;
  /** Nome auto-declarado: entrou por link, sem autenticar. */
  convidado: boolean;
  camera: boolean;
  microfone: boolean;
  tela: boolean;
};

export type SalaAoVivo = {
  nome: string;
  sid: string;
  participantes: number;
  /** Admins observando em silêncio — contados, mas fora da lista de pessoas. */
  observadores: number;
  desde: string;
  pessoas: PessoaAoVivo[];
};

export type ParticipacaoNoHistorico = {
  identity: string;
  nome: string;
  convidado: boolean;
  entrou: string;
  saiu: string | null;
  duracaoMinutos: number | null;
  fechamento: string | null;
};

export type ReuniaoNoHistorico = {
  id: string;
  sala: string;
  inicio: string;
  fim: string | null;
  duracaoMinutos: number | null;
  picoParticipantes: number;
  participacoes: ParticipacaoNoHistorico[];
};

async function buscar<T>(caminho: string): Promise<T> {
  const res = await fetch(caminho, { credentials: 'include' });
  if (!res.ok) {
    const corpo = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(corpo?.message ?? `Falha na requisição (${res.status})`);
  }
  return (await res.json()) as T;
}

export function buscarSalasAtivas(): Promise<SalaAoVivo[]> {
  return buscar<SalaAoVivo[]>('/api/admin/salas-ativas');
}

export function buscarHistorico(): Promise<ReuniaoNoHistorico[]> {
  return buscar<ReuniaoNoHistorico[]>('/api/admin/historico');
}
