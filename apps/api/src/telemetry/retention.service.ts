import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Apaga as amostras numéricas antigas. Só elas: são o volume (uma linha por
 * pessoa a cada 10 s). Os eventos são poucos e ficam.
 *
 * Um setInterval, e não um agendador: a tarefa é uma só, idempotente, e não
 * faz diferença se atrasar — não vale uma dependência.
 */
@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private readonly days: number;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.days = config.get<number>('TELEMETRY_SAMPLE_RETENTION_DAYS') ?? 5;
  }

  onModuleInit(): void {
    const run = (): void => {
      this.purge().catch((error: Error) => {
        this.logger.warn(`Limpeza das amostras falhou: ${error.message}`);
      });
    };
    run();
    this.timer = setInterval(run, HOUR_MS);
    // Não segura o processo de pé no desligamento.
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Antes deste instante, as amostras já foram (ou serão) apagadas. */
  cutoff(now: Date): Date {
    return new Date(now.getTime() - this.days * DAY_MS);
  }

  async purge(now = new Date()): Promise<number> {
    const { count } = await this.prisma.participantSample.deleteMany({
      where: { at: { lt: this.cutoff(now) } },
    });
    if (count > 0) {
      this.logger.log(`${count} amostras de telemetria apagadas (retenção de ${this.days} dias)`);
    }
    return count;
  }
}
