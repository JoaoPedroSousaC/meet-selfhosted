import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogService } from './log.service';
import { PainelController } from './painel.controller';
import { PainelService } from './painel.service';
import { ProjecaoService } from './projecao.service';
import { WebhookController } from './webhook.controller';

@Module({
  imports: [AuthModule],
  controllers: [WebhookController, PainelController],
  providers: [LogService, ProjecaoService, PainelService],
  exports: [LogService],
})
export class PainelModule {}
