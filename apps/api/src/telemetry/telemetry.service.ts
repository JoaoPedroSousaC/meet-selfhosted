import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TelemetryBatchDto } from './dto/telemetry-batch.dto';
import type { TelemetryClaims } from './telemetry-token.service';

@Injectable()
export class TelemetryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Grava um lote. Quem é a pessoa e em que sala ela está vem do token; do
   * corpo só se aproveita o que o token não tem como saber.
   */
  async ingest(claims: TelemetryClaims, batch: TelemetryBatchDto, now = new Date()): Promise<void> {
    // O relógio do navegador pode estar errado em horas. O `sentAt` é o mesmo
    // relógio, lido no envio: a diferença para o nosso é o desvio, e somá-lo a
    // cada horário o traz para o relógio do servidor. É isso que deixa um
    // evento que ficou na fila durante uma queda chegar com a hora certa.
    const skewMs = now.getTime() - Date.parse(batch.sentAt);
    const correct = (iso: string): Date =>
      new Date(Math.min(now.getTime(), Date.parse(iso) + skewMs));

    const origin = {
      roomName: claims.room,
      roomSid: batch.roomSid,
      participantSid: batch.participantSid,
      identity: claims.sub,
    };

    // skipDuplicates sobre o id vindo do cliente: um lote reenviado porque a
    // resposta se perdeu não grava nada duas vezes.
    await this.prisma.$transaction([
      this.prisma.participantEvent.createMany({
        data: batch.events.map((event) => ({
          ...origin,
          id: event.id,
          name: claims.name,
          type: event.type,
          data: event.data,
          occurredAt: correct(event.at),
          receivedAt: now,
        })),
        skipDuplicates: true,
      }),
      this.prisma.participantSample.createMany({
        data: batch.samples.map(({ at, ...measures }) => ({
          ...origin,
          ...measures,
          at: correct(at),
        })),
        skipDuplicates: true,
      }),
    ]);
  }
}
