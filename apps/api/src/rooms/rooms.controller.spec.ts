import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';
import { UsersService } from '../users/users.service';
import { LivekitService } from '../livekit/livekit.service';
import { SESSION_COOKIE } from '../auth/session';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';

describe('RoomsController', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rooms = { create: jest.fn(), listMine: jest.fn(), findBySlug: jest.fn() };
  const users = { findSafeById: jest.fn() };
  const livekit = { issueAccessToken: jest.fn(), wsUrl: 'ws://localhost:7880' };

  beforeEach(async () => {
    rooms.create.mockReset();
    rooms.listMine.mockReset();
    rooms.findBySlug.mockReset();
    users.findSafeById.mockReset();
    livekit.issueAccessToken.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SEGREDO })],
      controllers: [RoomsController],
      providers: [
        { provide: RoomsService, useValue: rooms },
        { provide: UsersService, useValue: users },
        { provide: LivekitService, useValue: livekit },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  function sessao(): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role: 'USER' })}`;
  }

  it('recusa criar sala sem sessão', async () => {
    await request(app.getHttpServer()).post('/rooms').send({ name: 'Daily' }).expect(401);
    expect(rooms.create).not.toHaveBeenCalled();
  });

  it('cria a sala em nome do usuário da sessão', async () => {
    rooms.create.mockResolvedValue({
      id: 'r1',
      slug: 'abc-defg-hij',
      name: 'Daily',
      createdAt: '2026-08-30T12:00:00.000Z',
    });

    const res = await request(app.getHttpServer())
      .post('/rooms')
      .set('Cookie', sessao())
      .send({ name: 'Daily' })
      .expect(201);

    expect(res.body.slug).toBe('abc-defg-hij');
    expect(rooms.create).toHaveBeenCalledWith('u1', 'Daily');
  });

  it('rejeita nome vazio com 400', async () => {
    await request(app.getHttpServer())
      .post('/rooms')
      .set('Cookie', sessao())
      .send({ name: '' })
      .expect(400);
    expect(rooms.create).not.toHaveBeenCalled();
  });

  it('lista apenas as salas do usuário da sessão', async () => {
    rooms.listMine.mockResolvedValue([]);
    await request(app.getHttpServer()).get('/rooms').set('Cookie', sessao()).expect(200);
    expect(rooms.listMine).toHaveBeenCalledWith('u1');
  });
});
