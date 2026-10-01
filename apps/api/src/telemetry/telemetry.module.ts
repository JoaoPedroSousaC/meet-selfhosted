import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TelemetryController } from './telemetry.controller';
import { TelemetryGuard } from './telemetry.guard';
import { TelemetryService } from './telemetry.service';
import { TelemetryTokenService } from './telemetry-token.service';

@Module({
  imports: [AuthModule],
  controllers: [TelemetryController],
  providers: [TelemetryTokenService, TelemetryGuard, TelemetryService],
  exports: [TelemetryTokenService],
})
export class TelemetryModule {}
