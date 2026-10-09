import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isGuest, type JoinFailureReport, type TelemetryValue } from '@meet/shared';
import { PrismaService } from '../prisma/prisma.service';
import { eventFields } from './event-summary';
import { maskIp } from './public-network';
import type { TelemetryClaims } from './telemetry-token.service';

const HOUR_MS = 60 * 60 * 1000;
/** Quanto a tela de conexões olha para trás. */
const WINDOW_HOURS = 24;
/** Um teto para a tela: falhas em massa são um incidente, não uma lista. */
const MAX_LISTED = 100;

export type JoinFailureView = {
  id: string;
  at: string;
  roomName: string;
  identity: string;
  name: string;
  isGuest: boolean;
  reason: string;
  message: string | null;
  elapsedMs: number | null;
  online: boolean | null;
  network: string | null;
  client: Record<string, TelemetryValue> | null;
};

@Injectable()
export class JoinFailuresService {
  constructor(private readonly prisma: PrismaService) {}

  /** Quem é a pessoa e em que sala ela tentou entrar vem do token, não do corpo. */
  async record(
    claims: TelemetryClaims,
    report: JoinFailureReport,
    now = new Date(),
    ip?: string,
  ): Promise<void> {
    await this.prisma.joinFailure.create({
      data: {
        roomName: claims.room,
        identity: claims.sub,
        name: claims.name,
        reason: report.reason,
        message: report.message,
        elapsedMs: report.elapsedMs,
        online: report.online,
        network: maskIp(ip),
        client: report.client as Prisma.InputJsonObject,
        occurredAt: now,
      },
    });
  }

  async recent(now = new Date()): Promise<JoinFailureView[]> {
    const rows = await this.prisma.joinFailure.findMany({
      where: { occurredAt: { gte: new Date(now.getTime() - WINDOW_HOURS * HOUR_MS) } },
      orderBy: { occurredAt: 'desc' },
      take: MAX_LISTED,
    });

    return rows.map((row) => ({
      id: row.id,
      at: row.occurredAt.toISOString(),
      roomName: row.roomName,
      identity: row.identity,
      name: row.name,
      isGuest: isGuest(row.identity),
      reason: row.reason,
      message: row.message,
      elapsedMs: row.elapsedMs,
      online: row.online,
      network: row.network,
      client: row.client === null ? null : eventFields(row.client),
    }));
  }
}
