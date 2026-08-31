import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { DashboardService, type HistoryMeeting, type LiveRoom } from './dashboard.service';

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

  @Get('history')
  history(): Promise<HistoryMeeting[]> {
    return this.dashboard.history();
  }
}
