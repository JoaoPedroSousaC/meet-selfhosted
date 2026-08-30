import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PainelService, type ReuniaoNoHistorico, type SalaAoVivo } from './painel.service';

/**
 * Somente leitura, e somente ADMIN. Nenhuma rota aqui emite token do LiveKit:
 * o painel monitora sem poder entrar nas reuniões.
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class PainelController {
  constructor(private readonly painel: PainelService) {}

  @Get('salas-ativas')
  salasAtivas(): Promise<SalaAoVivo[]> {
    return this.painel.salasAtivas();
  }

  @Get('historico')
  historico(): Promise<ReuniaoNoHistorico[]> {
    return this.painel.historico();
  }
}
