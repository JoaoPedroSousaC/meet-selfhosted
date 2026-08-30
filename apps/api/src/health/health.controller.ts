import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { LivekitService } from '../livekit/livekit.service';

type Estado = 'up' | 'down';

type HealthBody = {
  status: 'ok' | 'degraded';
  database: Estado;
  livekit: Estado;
};

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly livekit: LivekitService,
  ) {}

  @Get()
  async check(@Res() res: Response<HealthBody>): Promise<void> {
    const [database, livekit] = await Promise.all([
      this.pingDatabase(),
      this.livekit.isReachable().then((ok): Estado => (ok ? 'up' : 'down')),
    ]);
    const saudavel = database === 'up' && livekit === 'up';
    const body: HealthBody = {
      status: saudavel ? 'ok' : 'degraded',
      database,
      livekit,
    };
    res.status(saudavel ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json(body);
  }

  private async pingDatabase(): Promise<Estado> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'up';
    } catch {
      return 'down';
    }
  }
}
