import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { LivekitService } from '../livekit/livekit.service';
import { SESSION_COOKIE } from '../auth/session';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';

describe('DashboardController', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const dashboard = { activeRooms: jest.fn(), history: jest.fn() };
  const livekit = { issueAccessToken: jest.fn() };

  beforeEach(async () => {
    dashboard.activeRooms.mockReset().mockResolvedValue([]);
    dashboard.history.mockReset().mockResolvedValue([]);
    livekit.issueAccessToken.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: SECRET })],
      controllers: [DashboardController],
      providers: [
        { provide: DashboardService, useValue: dashboard },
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

  function session(role: 'ADMIN' | 'USER'): string {
    return `${SESSION_COOKIE}=${jwt.sign({ sub: 'u1', role })}`;
  }

  it('recusa sem sessão', async () => {
    await request(app.getHttpServer()).get('/admin/active-rooms').expect(401);
  });

  it('recusa papel USER com 403', async () => {
    // Saber quem está reunido com quem já é informação sensível.
    await request(app.getHttpServer())
      .get('/admin/active-rooms')
      .set('Cookie', session('USER'))
      .expect(403);
    expect(dashboard.activeRooms).not.toHaveBeenCalled();
  });

  it('devolve as salas ativas para ADMIN', async () => {
    dashboard.activeRooms.mockResolvedValue([
      {
        name: 'abc-defg-hij',
        sid: 'RM_1',
        participants: 2,
        observers: 1,
        since: '2026-08-30T12:00:00.000Z',
        people: [
          {
            identity: 'u1',
            name: 'Ana',
            isGuest: false,
            camera: true,
            microphone: false,
            screen: false,
          },
        ],
      },
    ]);

    const res = await request(app.getHttpServer())
      .get('/admin/active-rooms')
      .set('Cookie', session('ADMIN'))
      .expect(200);

    expect(res.body[0].participants).toBe(2);
    expect(res.body[0].people[0].microphone).toBe(false);
    expect(res.body[0].people[0].isGuest).toBe(false);
  });

  it('nunca emite token do LiveKit', async () => {
    // Controle não pode virar escuta de reunião. Se um dia alguém acrescentar
    // emissão de token no painel, este teste quebra.
    await request(app.getHttpServer())
      .get('/admin/active-rooms')
      .set('Cookie', session('ADMIN'))
      .expect(200);
    await request(app.getHttpServer())
      .get('/admin/history')
      .set('Cookie', session('ADMIN'))
      .expect(200);

    expect(livekit.issueAccessToken).not.toHaveBeenCalled();
  });

  it('devolve o histórico para ADMIN', async () => {
    dashboard.history.mockResolvedValue([
      {
        id: 's1',
        room: 'abc-defg-hij',
        startedAt: '2026-08-30T12:00:00.000Z',
        endedAt: '2026-08-30T13:00:00.000Z',
        durationMinutes: 60,
        peakParticipants: 3,
        participations: [],
      },
    ]);

    const res = await request(app.getHttpServer())
      .get('/admin/history')
      .set('Cookie', session('ADMIN'))
      .expect(200);

    expect(res.body[0].durationMinutes).toBe(60);
    // Sem before: a primeira página, a das reuniões mais recentes.
    expect(dashboard.history).toHaveBeenCalledWith({ before: undefined });
  });

  it('pagina o histórico com before', async () => {
    await request(app.getHttpServer())
      .get('/admin/history?before=2026-08-30T12:00:00.000Z')
      .set('Cookie', session('ADMIN'))
      .expect(200);

    expect(dashboard.history).toHaveBeenCalledWith({
      before: new Date('2026-08-30T12:00:00.000Z'),
    });
  });

  it('recusa before que não é um instante ISO', async () => {
    for (const before of ['ontem', '2026-13-45T99:00:00Z', '1756555200000']) {
      await request(app.getHttpServer())
        .get(`/admin/history?before=${encodeURIComponent(before)}`)
        .set('Cookie', session('ADMIN'))
        .expect(400);
    }

    expect(dashboard.history).not.toHaveBeenCalled();
  });
});
