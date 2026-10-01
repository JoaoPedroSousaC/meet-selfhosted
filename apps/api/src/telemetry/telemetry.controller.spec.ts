import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { emptySample } from '@meet/shared';
import { PresenceService } from './presence.service';
import { TelemetryController } from './telemetry.controller';
import { TelemetryGuard } from './telemetry.guard';
import { TelemetryService } from './telemetry.service';
import { TelemetryTokenService } from './telemetry-token.service';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
const AT = '2026-10-01T15:00:00.000Z';

function event(over: Record<string, unknown> = {}): Record<string, unknown> {
  return { id: randomUUID(), type: 'reconnecting', at: AT, data: {}, ...over };
}

function body(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sentAt: AT,
    roomSid: 'RM_1',
    participantSid: 'PA_1',
    events: [event()],
    samples: [emptySample(randomUUID(), AT)],
    ...over,
  };
}

describe('TelemetryController', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let bearer: string;
  const telemetry = { ingest: jest.fn() };
  const presence = { isPresent: jest.fn() };

  beforeEach(async () => {
    telemetry.ingest.mockReset().mockResolvedValue(undefined);
    presence.isPresent.mockReset().mockResolvedValue(true);
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [TelemetryController],
      providers: [
        TelemetryTokenService,
        TelemetryGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => SECRET } },
        { provide: TelemetryService, useValue: telemetry },
        { provide: PresenceService, useValue: presence },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    jwt = moduleRef.get(JwtService);
    const token = await moduleRef
      .get(TelemetryTokenService)
      .issue({ sub: 'guest:abc', name: 'Visitante', room: 'abc-defg-hij' });
    bearer = `Bearer ${token}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it('recusa sem token', async () => {
    await request(app.getHttpServer()).post('/telemetry').send(body()).expect(401);
    expect(telemetry.ingest).not.toHaveBeenCalled();
  });

  it('recusa um token de sessão no lugar do de telemetria', async () => {
    const session = jwt.sign({ sub: 'u1', role: 'ADMIN' });
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', `Bearer ${session}`)
      .send(body())
      .expect(401);
  });

  it('grava e responde 204, com quem é a pessoa vindo do token', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      // Um corpo tentando se passar por outra pessoa: tem que ser ignorado.
      .send(body({ identity: 'u-outra-pessoa', name: 'Impostor' }))
      .expect(204);

    const [claims, batch] = telemetry.ingest.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(claims).toEqual({ sub: 'guest:abc', name: 'Visitante', room: 'abc-defg-hij' });
    expect(batch).not.toHaveProperty('identity');
    expect(batch).not.toHaveProperty('name');
  });

  it('recusa com 403 quem não está na reunião, e confere a sala e o roomSid do lote', async () => {
    presence.isPresent.mockResolvedValue(false);

    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body())
      .expect(403);

    expect(presence.isPresent).toHaveBeenCalledWith('abc-defg-hij', 'RM_1', 'guest:abc');
    expect(telemetry.ingest).not.toHaveBeenCalled();
  });

  it('aceita a troca de rede', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(
        body({
          events: [
            event({
              type: 'network_changed',
              data: { fromType: 'wifi', toType: 'cellular', fromSpeed: '4g', toSpeed: '3g' },
            }),
          ],
        }),
      )
      .expect(204);
  });

  it('recusa tipo de evento desconhecido', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body({ events: [event({ type: 'inventado' })] }))
      .expect(400);
    expect(telemetry.ingest).not.toHaveBeenCalled();
  });

  it('recusa lote com mais de 50 eventos', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body({ events: Array.from({ length: 51 }, () => event()) }))
      .expect(400);
  });

  it('recusa lote com mais de 30 amostras', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body({ samples: Array.from({ length: 31 }, () => emptySample(randomUUID(), AT)) }))
      .expect(400);
  });

  it('recusa texto com mais de 200 caracteres', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body({ events: [event({ type: 'device_changed', data: { to: 'x'.repeat(201) } })] }))
      .expect(400);
  });

  it('recusa número que não é número', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body({ samples: [{ ...emptySample(randomUUID(), AT), rttMs: 'rápido' }] }))
      .expect(400);
  });

  it('barra o 31º lote do mesmo participante no mesmo minuto', async () => {
    for (let i = 0; i < 30; i += 1) {
      await request(app.getHttpServer())
        .post('/telemetry')
        .set('Authorization', bearer)
        .send(body())
        .expect(204);
    }
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('Authorization', bearer)
      .send(body())
      .expect(429);
    expect(telemetry.ingest).toHaveBeenCalledTimes(30);
  });
});
