import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { WebhookController } from './webhook.controller';
import { LogService } from './log.service';
import { ProjecaoService } from './projecao.service';
import { LivekitService } from '../livekit/livekit.service';

describe('POST /webhooks/livekit', () => {
  let app: INestApplication;
  const livekit = { receberWebhook: jest.fn() };
  const log = { registrar: jest.fn() };
  const projecao = { aplicar: jest.fn() };

  beforeEach(async () => {
    livekit.receberWebhook.mockReset();
    log.registrar.mockReset();
    projecao.aplicar.mockReset().mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [WebhookController],
      providers: [
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: log },
        { provide: ProjecaoService, useValue: projecao },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const evento = {
    id: 'evt-1',
    event: 'participant_joined',
    room: { name: 'abc-defg-hij', sid: 'RM_1' },
    participant: { identity: 'u1' },
  };

  function enviar() {
    return request(app.getHttpServer())
      .post('/webhooks/livekit')
      .set('Content-Type', 'application/webhook+json')
      .set('Authorization', 'jwt-do-livekit')
      .send(JSON.stringify(evento));
  }

  it('recusa 401 quando a assinatura é inválida', async () => {
    // Sem isto qualquer um forja entradas no log de auditoria.
    livekit.receberWebhook.mockRejectedValue(new UnauthorizedException('assinatura inválida'));
    await enviar().expect(401);
    expect(log.registrar).not.toHaveBeenCalled();
    expect(projecao.aplicar).not.toHaveBeenCalled();
  });

  it('grava o evento válido e projeta', async () => {
    livekit.receberWebhook.mockResolvedValue(evento);
    log.registrar.mockResolvedValue(true);

    const res = await enviar().expect(200);

    expect(res.body).toEqual({ recebido: true, novo: true });
    expect(log.registrar).toHaveBeenCalledWith(evento);
    expect(projecao.aplicar).toHaveBeenCalledWith(evento);
  });

  it('não reprojeta um evento repetido', async () => {
    // O LiveKit reenvia; reprocessar corromperia as projeções.
    livekit.receberWebhook.mockResolvedValue(evento);
    log.registrar.mockResolvedValue(false);

    const res = await enviar().expect(200);

    expect(res.body).toEqual({ recebido: true, novo: false });
    expect(projecao.aplicar).not.toHaveBeenCalled();
  });
});
