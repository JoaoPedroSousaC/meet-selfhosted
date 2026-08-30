import { Injectable, Logger } from '@nestjs/common';
import type { WebhookEvent } from 'livekit-server-sdk';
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
}
