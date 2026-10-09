import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { joinFailureSchema, type JoinFailureDto } from './dto/join-failure.dto';
import { telemetryBatchSchema, type TelemetryBatchDto } from './dto/telemetry-batch.dto';
import { JoinFailuresService } from './join-failures.service';
import { PresenceService } from './presence.service';
import { RateLimiter } from './rate-limiter';
import { TelemetryGuard, type TelemetryRequest } from './telemetry.guard';
import { TelemetryService } from './telemetry.service';

/** O normal são 6 lotes por minuto; o resto é folga para drenar a fila depois de uma queda. */
const BATCHES_PER_MINUTE = 30;

/** Um relato por tentativa de entrar; dez por minuto já é alguém apertando sem parar. */
const JOIN_FAILURES_PER_MINUTE = 10;

/**
 * Entrada da telemetria. Não exige sessão — convidado também reporta —, e por
 * isso tudo aqui é limitado: token próprio, tamanho do lote, lotes por minuto,
 * e presença de fato na reunião.
 */
@Controller('telemetry')
export class TelemetryController {
  private readonly limiter = new RateLimiter(BATCHES_PER_MINUTE, 60_000);
  private readonly joinFailureLimiter = new RateLimiter(JOIN_FAILURES_PER_MINUTE, 60_000);

  constructor(
    private readonly telemetry: TelemetryService,
    private readonly presence: PresenceService,
    private readonly joinFailures: JoinFailuresService,
  ) {}

  @Post()
  @UseGuards(TelemetryGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async receive(
    @Req() req: TelemetryRequest,
    @Body(new ZodValidationPipe(telemetryBatchSchema)) batch: TelemetryBatchDto,
  ): Promise<void> {
    if (!this.limiter.allow(req.telemetry.sub, Date.now())) {
      throw new HttpException('Telemetria em excesso', HttpStatus.TOO_MANY_REQUESTS);
    }
    const { room, sub } = req.telemetry;
    if (!(await this.presence.isPresent(room, batch.roomSid, sub))) {
      // 4xx: o navegador descarta o lote em vez de insistir.
      throw new ForbiddenException('Participante fora da reunião');
    }
    await this.telemetry.ingest(req.telemetry, batch, new Date(), req.ip);
  }

  /**
   * Quem tentou entrar e não conectou. Sem checagem de presença, de propósito:
   * para o LiveKit essa pessoa nunca esteve na sala. O token já prova que ela
   * recebeu acesso a esta reunião, e o limite por minuto segura o resto.
   */
  @Post('join-failure')
  @UseGuards(TelemetryGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async joinFailure(
    @Req() req: TelemetryRequest,
    @Body(new ZodValidationPipe(joinFailureSchema)) report: JoinFailureDto,
  ): Promise<void> {
    if (!this.joinFailureLimiter.allow(req.telemetry.sub, Date.now())) {
      throw new HttpException('Relatos em excesso', HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.joinFailures.record(req.telemetry, report, new Date(), req.ip);
  }
}
