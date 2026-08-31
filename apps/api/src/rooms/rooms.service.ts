import { Injectable, NotFoundException } from '@nestjs/common';
import { generateRoomSlug } from '@meet/shared';
import type { Room } from '@prisma/client';
import { LivekitService } from '../livekit/livekit.service';
import { PrismaService } from '../prisma/prisma.service';

/** 20 é o alvo do produto; 25 é a folga antes do SFU recusar. */
export const MAX_PARTICIPANTS = 25;

export type RoomView = {
  id: string;
  slug: string;
  name: string;
  createdAt: Date;
};

const CAMPOS = { id: true, slug: true, name: true, createdAt: true } as const;

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly livekit: LivekitService,
  ) {}

  async create(userId: string, name: string): Promise<RoomView> {
    const sala = await this.prisma.room.create({
      data: { slug: generateRoomSlug(), name, createdById: userId },
      select: CAMPOS,
    });

    // Depois do banco, nunca antes: uma sala no SFU sem registro correspondente
    // deixaria o log de auditoria da Fatia 5 incompleto.
    await this.livekit.createRoom(sala.slug, MAX_PARTICIPANTS);

    return sala;
  }

  findBySlug(slug: string): Promise<Room | null> {
    return this.prisma.room.findFirst({ where: { slug, archivedAt: null } });
  }

  /**
   * Arquiva a sala (soft delete: preserva o histórico de auditoria) e a encerra
   * no SFU, derrubando qualquer reunião em curso. Só o criador ou um ADMIN pode
   * remover — a checagem de permissão é do controller; aqui a regra é só não
   * deixar remover o que já foi removido.
   */
  async remove(slug: string): Promise<void> {
    const sala = await this.findBySlug(slug);
    if (!sala) {
      throw new NotFoundException('Sala não encontrada');
    }
    await this.prisma.room.update({
      where: { id: sala.id },
      data: { archivedAt: new Date() },
    });
    // Encerra a reunião ativa. Idempotente: se a sala não existir no SFU
    // (nunca teve reunião), o LiveKit não reclama.
    await this.livekit.deleteRoom(sala.slug);
  }

  listMine(userId: string): Promise<RoomView[]> {
    return this.prisma.room.findMany({
      where: { createdById: userId, archivedAt: null },
      orderBy: { createdAt: 'desc' },
      select: CAMPOS,
    });
  }
}
