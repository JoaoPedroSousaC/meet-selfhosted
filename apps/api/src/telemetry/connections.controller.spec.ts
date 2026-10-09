import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { SESSION_COOKIE } from '../auth/session';
import { ConnectionsController } from './connections.controller';
import { ConnectionsService } from './connections.service';
import { JoinFailuresService } from './join-failures.service';
import { MeetingService } from './meeting.service';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';

describe('ConnectionsController', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const connections = { live: jest.fn(), detail: jest.fn() };
  const meetings = { meeting: jest.fn() };
  const joinFailures = { recent: jest.fn() };

  beforeEach(async () => {
    connections.live.mockReset().mockResolvedValue([]);
    connections.detail.mockReset().mockResolvedValue({ identity: 'u1', events: [], samples: [] });
    joinFailures.recent.mockReset().mockResolvedValue([{ id: 'f1', reason: 'Timeout' }]);
    meetings.meeting.mockReset().mockResolvedValue({ roomSid: 'RM_1', lanes: [], incidents: [] });
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [ConnectionsController],
      providers: [
        { provide: ConnectionsService, useValue: connections },
        { provide: MeetingService, useValue: meetings },
        { provide: JoinFailuresService, useValue: joinFailures },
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

  function session(role: 'ADMIN' | 'USER'): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role })}`;
  }

  it('recusa sem sessão', async () => {
    await request(app.getHttpServer()).get('/admin/connections').expect(401);
    await request(app.getHttpServer()).get('/admin/connections/RM_1/u1').expect(401);
  });

  it('recusa papel USER com 403', async () => {
    // Qual aparelho cada pessoa usa e como está a rede dela é dado sensível.
    await request(app.getHttpServer())
      .get('/admin/connections')
      .set('Cookie', session('USER'))
      .expect(403);
    await request(app.getHttpServer())
      .get('/admin/connections/RM_1/u1')
      .set('Cookie', session('USER'))
      .expect(403);
    expect(connections.live).not.toHaveBeenCalled();
    expect(connections.detail).not.toHaveBeenCalled();
  });

  it('devolve o ao vivo para ADMIN', async () => {
    connections.live.mockResolvedValue([{ name: 'abc-defg-hij', sid: 'RM_1', people: [] }]);
    const res = await request(app.getHttpServer())
      .get('/admin/connections')
      .set('Cookie', session('ADMIN'))
      .expect(200);
    expect(res.body[0].sid).toBe('RM_1');
  });

  it('entrega a identity de convidado inteira ao serviço', async () => {
    // guest:… tem dois-pontos e chega codificada na URL.
    await request(app.getHttpServer())
      .get(`/admin/connections/RM_1/${encodeURIComponent('guest:abc-123')}`)
      .set('Cookie', session('ADMIN'))
      .expect(200);
    expect(connections.detail).toHaveBeenCalledWith('RM_1', 'guest:abc-123');
  });

  it('devolve a reunião inteira para ADMIN', async () => {
    const res = await request(app.getHttpServer())
      .get('/admin/connections/RM_1')
      .set('Cookie', session('ADMIN'))
      .expect(200);
    expect(res.body.roomSid).toBe('RM_1');
    expect(meetings.meeting).toHaveBeenCalledWith('RM_1');
  });

  it('recusa a reunião inteira para USER', async () => {
    await request(app.getHttpServer())
      .get('/admin/connections/RM_1')
      .set('Cookie', session('USER'))
      .expect(403);
    expect(meetings.meeting).not.toHaveBeenCalled();
  });

  it('lista as falhas de entrada para o ADMIN, sem confundir com uma reunião', async () => {
    const res = await request(app.getHttpServer())
      .get('/admin/connections/join-failures')
      .set('Cookie', session('ADMIN'))
      .expect(200);

    expect(res.body).toEqual([{ id: 'f1', reason: 'Timeout' }]);
    expect(meetings.meeting).not.toHaveBeenCalled();
  });

  it('recusa as falhas de entrada para quem não é ADMIN', async () => {
    await request(app.getHttpServer()).get('/admin/connections/join-failures').expect(401);
    await request(app.getHttpServer())
      .get('/admin/connections/join-failures')
      .set('Cookie', session('USER'))
      .expect(403);
    expect(joinFailures.recent).not.toHaveBeenCalled();
  });
});
