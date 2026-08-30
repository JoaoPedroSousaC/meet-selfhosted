import { Injectable } from '@nestjs/common';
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

  listMine(userId: string): Promise<RoomView[]> {
    return this.prisma.room.findMany({
      where: { createdById: userId, archivedAt: null },
      orderBy: { createdAt: 'desc' },
      select: CAMPOS,
    });
  }
}
