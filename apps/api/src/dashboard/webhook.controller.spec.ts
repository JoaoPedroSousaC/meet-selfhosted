import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { WebhookController } from './webhook.controller';
import { LogService } from './log.service';
import { ProjectionService } from './projection.service';
import { LivekitService } from '../livekit/livekit.service';

describe('POST /webhooks/livekit', () => {
  let app: INestApplication;
  const livekit = { receiveWebhook: jest.fn() };
  const log = { record: jest.fn() };
  const projection = { apply: jest.fn() };

  beforeEach(async () => {
    livekit.receiveWebhook.mockReset();
    log.record.mockReset();
    projection.apply.mockReset().mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({
      controllers: [WebhookController],
      providers: [
        { provide: LivekitService, useValue: livekit },
        { provide: LogService, useValue: log },
        { provide: ProjectionService, useValue: projection },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const event = {
    id: 'evt-1',
    event: 'participant_joined',
    room: { name: 'abc-defg-hij', sid: 'RM_1' },
    participant: { identity: 'u1' },
  };

  function send() {
    return request(app.getHttpServer())
      .post('/webhooks/livekit')
      .set('Content-Type', 'application/webhook+json')
      .set('Authorization', 'jwt-do-livekit')
      .send(JSON.stringify(event));
  }

  it('recusa 401 quando a assinatura é inválida', async () => {
    // Sem isto qualquer um forja entradas no log de auditoria.
    livekit.receiveWebhook.mockRejectedValue(new UnauthorizedException('assinatura inválida'));
    await send().expect(401);
    expect(log.record).not.toHaveBeenCalled();
    expect(projection.apply).not.toHaveBeenCalled();
  });

  it('grava o evento válido e projeta', async () => {
    livekit.receiveWebhook.mockResolvedValue(event);
    log.record.mockResolvedValue(true);

    const res = await send().expect(200);

    expect(res.body).toEqual({ received: true, isNew: true });
    expect(log.record).toHaveBeenCalledWith(event);
    expect(projection.apply).toHaveBeenCalledWith(event);
  });

  it('não reprojeta um evento repetido', async () => {
    livekit.receiveWebhook.mockResolvedValue(event);
    log.record.mockResolvedValue(false);

    const res = await send().expect(200);

    expect(res.body).toEqual({ received: true, isNew: false });
    expect(projection.apply).not.toHaveBeenCalled();
  });
});
