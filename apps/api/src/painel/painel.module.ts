import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogService } from './log.service';
import { ProjecaoService } from './projecao.service';
import { WebhookController } from './webhook.controller';

@Module({
  imports: [AuthModule],
  controllers: [WebhookController],
  providers: [LogService, ProjecaoService],
})
export class PainelModule {}
