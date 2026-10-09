import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ConnectionsController } from './connections.controller';
import { ConnectionsService } from './connections.service';
import { JoinFailuresService } from './join-failures.service';
import { MeetingService } from './meeting.service';
import { PresenceService } from './presence.service';
import { RetentionService } from './retention.service';
import { TelemetryController } from './telemetry.controller';
import { TelemetryGuard } from './telemetry.guard';
import { TelemetryService } from './telemetry.service';
import { TelemetryTokenService } from './telemetry-token.service';

@Module({
  imports: [AuthModule],
  controllers: [TelemetryController, ConnectionsController],
  providers: [
    TelemetryTokenService,
    TelemetryGuard,
    TelemetryService,
    RetentionService,
    ConnectionsService,
    PresenceService,
    MeetingService,
    JoinFailuresService,
  ],
  exports: [TelemetryTokenService],
})
export class TelemetryModule {}
