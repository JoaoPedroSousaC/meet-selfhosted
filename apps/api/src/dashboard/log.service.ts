import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { WebhookEvent } from 'livekit-server-sdk';
import { createObserverIdentity } from '@meet/shared';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LogService {
  private readonly logger = new Logger(LogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Grava o evento cru. Devolve false se ele já era conhecido. */
  async record(event: WebhookEvent): Promise<boolean> {
    const existing = await this.prisma.roomEvent.findUnique({ where: { eventId: event.id } });
    if (existing) {
      this.logger.debug(`Evento repetido ignorado: ${event.id}`);
      return false;
    }

    await this.prisma.roomEvent.create({
      data: {
        eventId: event.id,
        type: event.event,
        roomName: event.room?.name ?? '',
        roomSid: event.room?.sid ?? null,
        identity: event.participant?.identity ?? null,
        // Gravado como veio: é o que permite reconstruir as projeções depois.
        payload: JSON.parse(
          JSON.stringify(event, (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v)),
        ) as Prisma.InputJsonValue,
        occurredAt: new Date(Number(event.createdAt) * 1000),
      },
    });
    return true;
  }

  /**
   * Evento de aplicação — não vem do LiveKit — gerado no momento em que o token
   * de observação é emitido: assim o rastro existe mesmo que o admin nunca
   * chegue a conectar, e independe do comportamento do grant `hidden`.
   */
  async recordObservation(roomName: string, adminUserId: string, adminName: string): Promise<void> {
    await this.prisma.roomEvent.create({
      data: {
        eventId: `observer-${randomUUID()}`,
        type: 'observer_watch',
        roomName,
        identity: createObserverIdentity(adminUserId),
        payload: { adminUserId, adminName },
        occurredAt: new Date(),
      },
    });
  }
}
