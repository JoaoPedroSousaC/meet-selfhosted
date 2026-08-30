import { Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { LivekitService } from '../livekit/livekit.service';
import { LogService } from './log.service';
import { ProjecaoService } from './projecao.service';

@Controller('webhooks')
export class WebhookController {
  constructor(
    private readonly livekit: LivekitService,
    private readonly log: LogService,
    private readonly projecao: ProjecaoService,
  ) {}

  @Post('livekit')
  @HttpCode(HttpStatus.OK)
  async receber(@Req() req: RawBodyRequest<Request>): Promise<{ recebido: true; novo: boolean }> {
    const corpo = req.rawBody?.toString('utf8') ?? '';
    const evento = await this.livekit.receberWebhook(corpo, req.headers.authorization);

    const novo = await this.log.registrar(evento);
    // Só projeta o que é novo: reprocessar um reenvio corromperia as projeções.
    if (novo) {
      await this.projecao.aplicar(evento);
    }
    return { recebido: true, novo };
  }
}
