import { Injectable } from '@nestjs/common';
import { TrackSource, type ParticipantInfo } from '@livekit/protocol';
import { ehConvidado, ehObservador } from '@meet/shared';
import { LivekitService } from '../livekit/livekit.service';
import { PrismaService } from '../prisma/prisma.service';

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

export type ReuniaoNoHistorico = {
  id: string;
  sala: string;
  inicio: string;
  fim: string | null;
  duracaoMinutos: number | null;
  picoParticipantes: number;
  participacoes: Array<{
    identity: string;
    nome: string;
    convidado: boolean;
    entrou: string;
    saiu: string | null;
    duracaoMinutos: number | null;
    fechamento: string | null;
  }>;
};

/** Uma track conta como ativa quando existe e não está mutada. */
function ativa(p: ParticipantInfo, fonte: TrackSource): boolean {
  return p.tracks.some((t) => t.source === fonte && !t.muted);
}

@Injectable()
export class PainelService {
  constructor(
    private readonly livekit: LivekitService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Estado ao vivo, direto da API do SFU: sempre correto, sem memória.
   * Lê apenas metadados — nenhuma track é assinada, custo de banda zero.
   */
  async salasAtivas(): Promise<SalaAoVivo[]> {
    const salas = await this.livekit.listRooms();

    return Promise.all(
      salas.map(async (sala) => {
        const todos = await this.livekit.listParticipants(sala.name);
        // Observadores invisíveis saem da contagem e da lista: eles não são
        // participantes da reunião, e a contagem tem que bater com o que os
        // próprios participantes veem.
        const observando = todos.filter((p) => ehObservador(p.identity)).length;
        const pessoas = todos.filter((p) => !ehObservador(p.identity));
        return {
          nome: sala.name,
          sid: sala.sid,
          participantes: pessoas.length,
          observadores: observando,
          desde: new Date(Number(sala.creationTime) * 1000).toISOString(),
          pessoas: pessoas.map((p) => ({
            identity: p.identity,
            nome: p.name || p.identity,
            convidado: ehConvidado(p.identity),
            camera: ativa(p, TrackSource.CAMERA),
            microfone: ativa(p, TrackSource.MICROPHONE),
            tela: ativa(p, TrackSource.SCREEN_SHARE),
          })),
        };
      }),
    );
  }

  /** Histórico permanente, vindo das projeções do log. */
  async historico(limite = 50): Promise<ReuniaoNoHistorico[]> {
    const sessoes = await this.prisma.meetingSession.findMany({
      orderBy: { startedAt: 'desc' },
      take: limite,
      include: { participations: { orderBy: { joinedAt: 'asc' } } },
    });

    return sessoes.map((s) => ({
      id: s.id,
      sala: s.roomName,
      inicio: s.startedAt.toISOString(),
      fim: s.endedAt?.toISOString() ?? null,
      duracaoMinutos: s.endedAt
        ? Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 60000)
        : null,
      picoParticipantes: s.peakParticipants,
      participacoes: s.participations.map((p) => ({
        identity: p.identity,
        nome: p.name,
        convidado: p.origin === 'GUEST',
        entrou: p.joinedAt.toISOString(),
        saiu: p.leftAt?.toISOString() ?? null,
        duracaoMinutos: p.durationSeconds === null ? null : Math.round(p.durationSeconds / 60),
        fechamento: p.closedBy,
      })),
    }));
  }
}
