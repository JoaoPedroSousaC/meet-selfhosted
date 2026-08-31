import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { WebhookEvent } from 'livekit-server-sdk';
import { identityDeObservador } from '@meet/shared';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LogService {
  private readonly logger = new Logger(LogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Grava o evento cru. Devolve false se ele já era conhecido. */
  async registrar(evento: WebhookEvent): Promise<boolean> {
    const ja = await this.prisma.roomEvent.findUnique({ where: { eventId: evento.id } });
    if (ja) {
      this.logger.debug(`Evento repetido ignorado: ${evento.id}`);
      return false;
    }

    await this.prisma.roomEvent.create({
      data: {
        eventId: evento.id,
        type: evento.event,
        roomName: evento.room?.name ?? '',
        roomSid: evento.room?.sid ?? null,
        identity: evento.participant?.identity ?? null,
        // Gravado como veio: é o que permite reconstruir as projeções depois.
        payload: JSON.parse(
          JSON.stringify(evento, (_k, v: unknown) =>
            typeof v === 'bigint' ? v.toString() : v,
          ),
        ) as Prisma.InputJsonValue,
        occurredAt: new Date(Number(evento.createdAt) * 1000),
      },
    });
    return true;
  }

  /**
   * Registra que um admin entrou para observar em silêncio. Este é um evento
   * de aplicação — não vem do LiveKit — e por isso é gerado aqui, no momento
   * em que o token de observação é emitido: assim o rastro existe mesmo que o
   * admin nunca chegue a conectar, e independe do comportamento do hidden.
   */
  async registrarObservacao(roomName: string, adminUserId: string, adminName: string): Promise<void> {
    await this.prisma.roomEvent.create({
      data: {
        eventId: `observer-${randomUUID()}`,
        type: 'observer_watch',
        roomName,
        identity: identityDeObservador(adminUserId),
        payload: { adminUserId, adminName },
        occurredAt: new Date(),
      },
    });
  }
}
