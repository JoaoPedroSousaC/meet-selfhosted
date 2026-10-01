import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RetentionService } from './retention.service';
import { TelemetryController } from './telemetry.controller';
import { TelemetryGuard } from './telemetry.guard';
import { TelemetryService } from './telemetry.service';
import { TelemetryTokenService } from './telemetry-token.service';

@Module({
  imports: [AuthModule],
  controllers: [TelemetryController],
  providers: [TelemetryTokenService, TelemetryGuard, TelemetryService, RetentionService],
  exports: [TelemetryTokenService],
})
export class TelemetryModule {}
