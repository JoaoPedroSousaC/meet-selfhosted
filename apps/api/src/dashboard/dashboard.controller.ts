import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DashboardService, type HistoryMeeting, type LiveRoom } from './dashboard.service';

/**
 * Um instante ISO 8601 de verdade. `new Date()` aceitaria quase qualquer coisa
 * ("ontem" vira Invalid Date, um número vira 1970) e a página viria errada sem
 * aviso; melhor recusar com 400.
 */
const beforeSchema = z.string().datetime({ offset: true }).optional();

/**
 * Somente leitura, e somente ADMIN. Nenhuma rota aqui emite token do LiveKit:
 * o painel monitora sem poder entrar nas reuniões.
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('active-rooms')
  activeRooms(): Promise<LiveRoom[]> {
    return this.dashboard.activeRooms();
  }

  /** `before`: o início da reunião mais antiga já carregada, para a próxima página. */
  @Get('history')
  history(
    @Query('before', new ZodValidationPipe(beforeSchema)) before: string | undefined,
  ): Promise<HistoryMeeting[]> {
    return this.dashboard.history({ before: before === undefined ? undefined : new Date(before) });
  }
}
