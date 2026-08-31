import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LogService } from './log.service';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { ProjectionService } from './projection.service';
import { WebhookController } from './webhook.controller';

@Module({
  imports: [AuthModule],
  controllers: [WebhookController, DashboardController],
  providers: [LogService, ProjectionService, DashboardService],
  exports: [LogService],
})
export class DashboardModule {}
