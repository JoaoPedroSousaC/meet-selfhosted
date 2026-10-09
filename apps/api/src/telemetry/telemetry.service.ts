import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { TelemetryServerEventType } from '@meet/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { TelemetryBatchDto } from './dto/telemetry-batch.dto';
import { eventFields } from './event-summary';
import { maskIp } from './public-network';
import type { TelemetryClaims } from './telemetry-token.service';

const PUBLIC_NETWORK: TelemetryServerEventType = 'public_network_changed';

/** Passou disso, a memória das redes é esquecida e volta a ser lida do banco. */
const MAX_REMEMBERED_NETWORKS = 5000;

type NetworkChange = { from: string | null; to: string };

@Injectable()
export class TelemetryService {
  /** A última rede pública vista de cada pessoa em cada reunião (`roomSid|identity`). */
  private readonly networks = new Map<string, string | null>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Grava um lote. Quem é a pessoa e em que sala ela está vem do token; do
   * corpo só se aproveita o que o token não tem como saber.
   *
   * `ip` é o endereço de quem enviou, visto pela API: é dele que sai a troca de
   * rede (Wi-Fi → 4G, um Wi-Fi para outro), que o navegador não informa.
   */
  async ingest(
    claims: TelemetryClaims,
    batch: TelemetryBatchDto,
    now = new Date(),
    ip?: string,
  ): Promise<void> {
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

    const network = maskIp(ip);
    const change = network ? await this.networkChange(origin, network) : null;

    // skipDuplicates sobre o id vindo do cliente: um lote reenviado porque a
    // resposta se perdeu não grava nada duas vezes.
    await this.prisma.$transaction([
      this.prisma.participantEvent.createMany({
        data: [
          ...batch.events.map((event) => ({
            ...origin,
            id: event.id,
            name: claims.name,
            type: event.type,
            data: event.data,
            occurredAt: correct(event.at),
            receivedAt: now,
          })),
          ...(change
            ? [
                {
                  ...origin,
                  id: randomUUID(),
                  name: claims.name,
                  type: PUBLIC_NETWORK,
                  data: change,
                  occurredAt: now,
                  receivedAt: now,
                },
              ]
            : []),
        ],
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

    // Só depois de gravar: se a transação falhar, a troca é vista de novo no
    // próximo lote em vez de se perder.
    if (network) this.remember(`${origin.roomSid}|${origin.identity}`, network);
  }

  /** A troca de rede desde o último lote, ou nulo se a rede é a mesma. */
  private async networkChange(
    origin: { roomSid: string; identity: string },
    network: string,
  ): Promise<NetworkChange | null> {
    const key = `${origin.roomSid}|${origin.identity}`;
    let last = this.networks.get(key);

    if (last === undefined) {
      // Memória vazia (primeiro lote, ou a API reiniciou): o banco sabe.
      const row = await this.prisma.participantEvent.findFirst({
        where: { roomSid: origin.roomSid, identity: origin.identity, type: PUBLIC_NETWORK },
        orderBy: { occurredAt: 'desc' },
        select: { data: true },
      });
      const to = row ? eventFields(row.data)['to'] : null;
      last = typeof to === 'string' ? to : null;
    }

    return last === network ? null : { from: last, to: network };
  }

  private remember(key: string, network: string): void {
    if (this.networks.size >= MAX_REMEMBERED_NETWORKS && !this.networks.has(key)) {
      this.networks.clear();
    }
    this.networks.set(key, network);
  }
}
