import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TelemetryTokenService } from './telemetry-token.service';

@Module({
  imports: [AuthModule],
  providers: [TelemetryTokenService],
  exports: [TelemetryTokenService],
})
export class TelemetryModule {}
