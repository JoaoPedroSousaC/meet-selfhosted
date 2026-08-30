import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthController } from './health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { LivekitService } from '../livekit/livekit.service';

describe('GET /health', () => {
  let app: INestApplication;
  const prisma = { $queryRaw: jest.fn() };
  const livekit = { isReachable: jest.fn() };

  beforeEach(async () => {
    prisma.$queryRaw.mockReset();
    livekit.isReachable.mockReset();
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: LivekitService, useValue: livekit },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('responde 200 quando banco e livekit respondem', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    livekit.isReachable.mockResolvedValue(true);
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up', livekit: 'up' });
  });

  it('responde 503 quando o banco cai', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    livekit.isReachable.mockResolvedValue(true);
    const res = await request(app.getHttpServer()).get('/health').expect(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'down', livekit: 'up' });
  });

  it('responde 503 quando o livekit cai', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    livekit.isReachable.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get('/health').expect(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'up', livekit: 'down' });
  });
});
