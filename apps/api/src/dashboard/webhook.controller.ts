import { Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { LivekitService } from '../livekit/livekit.service';
import { LogService } from './log.service';
import { ProjectionService } from './projection.service';

@Controller('webhooks')
export class WebhookController {
  constructor(
    private readonly livekit: LivekitService,
    private readonly log: LogService,
    private readonly projection: ProjectionService,
  ) {}

  @Post('livekit')
  @HttpCode(HttpStatus.OK)
  async receive(@Req() req: RawBodyRequest<Request>): Promise<{ received: true; isNew: boolean }> {
    const rawBody = req.rawBody?.toString('utf8') ?? '';
    const event = await this.livekit.receiveWebhook(rawBody, req.headers.authorization);

    const isNew = await this.log.record(event);
    // Só projeta o que é novo: reprocessar um reenvio corromperia as projeções.
    if (isNew) {
      await this.projection.apply(event);
    }
    return { received: true, isNew };
  }
}
