import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './config/env.schema';
import { HealthController } from './health/health.controller';
import { LivekitModule } from './livekit/livekit.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PrismaModule } from './prisma/prisma.module';
import { RoomsModule } from './rooms/rooms.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    LivekitModule,
    UsersModule,
    AuthModule,
    RoomsModule,
    DashboardModule,
    TelemetryModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
